// Opens a web page that a VISITOR gave us the address of — safely.
//
// Fetching a stranger's link from a server is risky: the address could point
// back at our own network ("http://localhost:3001", a cloud provider's
// metadata address, an office router...). This helper refuses anything that
// is not an ordinary public website:
//
//   - only http:// and https://, only the standard ports
//   - the host must resolve to public internet addresses. The check happens
//     at the moment of connecting, so a host cannot pass the check and then
//     switch to a private address
//   - redirects are followed by hand, and every hop is checked again
//   - the download is capped in size and time, and must be an HTML page
//
// It never throws: it returns { ok: true, html, finalUrl } or
// { ok: false, reason }.

import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

const USER_AGENT = 'ShopMateBot/1.0 (shopping research; fetches one page when a user asks about it)';

// Addresses that are never a public website.
const blocked = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // this computer
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
]) {
  blocked.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
  ['::', 127], // unspecified and this computer (:: and ::1)
  ['64:ff9b::', 96], // NAT64
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // private
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
]) {
  blocked.addSubnet(address, prefix, 'ipv6');
}

export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) {
    // "::ffff:10.0.0.1" is an IPv4 address written the IPv6 way.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return !blocked.check(mapped[1], 'ipv4');
    return !blocked.check(address, 'ipv6');
  }
  return false;
}

// Used in place of the normal DNS lookup: resolves the host, then refuses to
// connect if ANY of its addresses is private.
export function guardedLookup(hostname, options, callback) {
  const done = typeof options === 'function' ? options : callback;
  const settings = typeof options === 'function' ? {} : options || {};

  dns.lookup(hostname, { ...settings, all: true }, (error, addresses) => {
    if (error) return done(error);
    const list = Array.isArray(addresses) ? addresses : [];
    if (list.length === 0 || list.some((entry) => !isPublicAddress(entry.address))) {
      return done(Object.assign(new Error('That address is not a public website.'), { code: 'EBLOCKED' }));
    }
    if (settings.all) return done(null, list);
    return done(null, list[0].address, list[0].family);
  });
}

// Checks an address before any network activity. Returns a URL or null.
export function parsePublicUrl(value, { allowPrivateHosts = false } = {}) {
  let url;
  try {
    url = new URL(String(value ?? '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (!url.hostname || !url.hostname.includes('.') && !allowPrivateHosts) return null;

  if (!allowPrivateHosts) {
    if (url.port) return null; // standard ports only
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) return null;
    // A host written as a raw IP address skips DNS, so check it here.
    if (net.isIP(host) && !isPublicAddress(host)) return null;
  }
  return url;
}

function requestOnce(url, { timeoutMs, maxBytes, allowPrivateHosts }) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };

    const options = {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml;q=0.9',
        'Accept-Language': 'en',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    };
    if (!allowPrivateHosts) options.lookup = guardedLookup;

    let request;
    try {
      request = (url.protocol === 'https:' ? https : http).request(url, options, onResponse);
    } catch {
      finish({ ok: false, reason: 'network' });
      return;
    }

    function onResponse(response) {
      const status = response.statusCode || 0;

      if (status >= 300 && status < 400 && response.headers.location) {
        response.resume();
        return finish({ redirect: response.headers.location });
      }
      if (status !== 200) {
        response.resume();
        return finish({ ok: false, reason: `http_${status}` });
      }

      const type = String(response.headers['content-type'] || '').toLowerCase();
      if (type && !type.includes('html')) {
        response.destroy();
        return finish({ ok: false, reason: 'not_html' });
      }

      // Undo compression, counting the bytes AFTER decompression so a tiny
      // "zip bomb" cannot balloon in memory.
      const encoding = String(response.headers['content-encoding'] || '').toLowerCase();
      let stream = response;
      if (encoding === 'gzip' || encoding === 'x-gzip') stream = response.pipe(zlib.createGunzip());
      else if (encoding === 'deflate') stream = response.pipe(zlib.createInflate());
      else if (encoding === 'br') stream = response.pipe(zlib.createBrotliDecompress());

      const chunks = [];
      let size = 0;
      const deliver = () => finish({ ok: true, html: Buffer.concat(chunks).toString('utf8') });

      stream.on('data', (chunk) => {
        if (settled) return;
        const room = maxBytes - size;
        chunks.push(chunk.length > room ? chunk.subarray(0, room) : chunk);
        size += chunk.length;
        if (size >= maxBytes) {
          // The top of a page holds everything we read (title, price data),
          // so a very long page is cut off rather than refused.
          deliver();
          request.destroy();
        }
      });
      stream.on('end', deliver);
      stream.on('error', () => (chunks.length > 0 ? deliver() : finish({ ok: false, reason: 'network' })));
      return undefined;
    }

    timer = setTimeout(() => {
      finish({ ok: false, reason: 'timeout' });
      request.destroy();
    }, timeoutMs);

    request.on('error', (error) => {
      finish({ ok: false, reason: error.code === 'EBLOCKED' ? 'blocked_address' : 'network' });
    });
    request.end();
  });
}

export async function safeFetchPage(address, { timeoutMs = 8000, maxBytes = 1_500_000, maxRedirects = 4, allowPrivateHosts = false } = {}) {
  let url = parsePublicUrl(address, { allowPrivateHosts });
  if (!url) return { ok: false, reason: 'blocked_address' };

  const deadline = Date.now() + timeoutMs;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return { ok: false, reason: 'timeout' };

    const result = await requestOnce(url, { timeoutMs: remaining, maxBytes, allowPrivateHosts });
    if (!result.redirect) {
      return result.ok ? { ok: true, html: result.html, finalUrl: url.href } : result;
    }

    // A redirect: work out where it points and check that address too.
    let next;
    try {
      next = new URL(result.redirect, url);
    } catch {
      return { ok: false, reason: 'bad_redirect' };
    }
    url = parsePublicUrl(next.href, { allowPrivateHosts });
    if (!url) return { ok: false, reason: 'blocked_address' };
  }

  return { ok: false, reason: 'too_many_redirects' };
}
