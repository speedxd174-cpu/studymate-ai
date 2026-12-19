// Gathers the evidence for "is this listing suspicious?":
//
//   1. automatic checks on the web address (fake brand names, no https, ...)
//   2. the facts the listing page itself publishes (name, price, seller),
//      read through the safe page fetcher
//   3. how old the website is (a shop registered three weeks ago selling
//      at half price is a classic warning sign)
//   4. automatic checks on the listing's wording
//
// Everything here is rule-based. The AI's opinion is added afterwards by the
// controller. Nothing in this file throws: a step that fails simply adds no
// evidence.

import { safeFetchPage, parsePublicUrl } from '../utils/safeFetch.js';
import { extractProductFacts } from '../utils/productPage.js';
import { analyzeText, analyzeUrl, riskFromSignals, splitHost } from '../utils/listingSignals.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Asks the public domain registry (RDAP, the modern "whois") when a website's
// name was registered. Returns a Date or null. Many country endings (.np,
// .in, ...) do not publish this; then we simply learn nothing.
async function lookUpRegistrationDate(domain, timeoutMs) {
  const response = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
    headers: { Accept: 'application/rdap+json, application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  const event = (data?.events || []).find((item) => item?.eventAction === 'registration');
  const date = event?.eventDate ? new Date(event.eventDate) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function ageSignal(registeredOn, now = new Date()) {
  const days = Math.floor((now.getTime() - registeredOn.getTime()) / DAY_MS);
  if (days < 0) return null;
  const since = registeredOn.toISOString().slice(0, 10);

  if (days < 90) {
    return {
      id: 'new-website',
      severity: 'high',
      title: 'Brand-new website',
      detail: `This website's name was registered only ${days} day${days === 1 ? '' : 's'} ago (${since}). Fake shops are usually weeks old; established shops are years old.`,
    };
  }
  if (days < 365) {
    return {
      id: 'young-website',
      severity: 'medium',
      title: 'Website is less than a year old',
      detail: `This website's name was registered on ${since}. A young shop is not necessarily dishonest, but it has little track record to check.`,
    };
  }
  return {
    id: 'established-website',
    severity: 'info',
    title: 'Website has been around for years',
    detail: `This website's name was registered on ${since}. Age is a good sign, though old sites can still host bad sellers.`,
  };
}

export function createListingService(settings = {}, overrides = {}) {
  const {
    readPages = true,
    checkDomainAge = true,
    timeoutMs = 8000,
    allowPrivateHosts = false,
  } = settings;

  const fetchPage = overrides.fetchPage ?? safeFetchPage;
  const registrationDate = overrides.registrationDate ?? lookUpRegistrationDate;

  // Opens a product page and returns the facts it publishes.
  // { fetched: true, facts, finalUrl } or { fetched: false, reason }
  async function readPage(address) {
    if (!readPages) return { fetched: false, reason: 'disabled' };
    const url = parsePublicUrl(address, { allowPrivateHosts });
    if (!url) return { fetched: false, reason: 'blocked_address' };

    try {
      const result = await fetchPage(url.href, { timeoutMs, allowPrivateHosts });
      if (!result.ok) return { fetched: false, reason: result.reason };
      return { fetched: true, facts: extractProductFacts(result.html), finalUrl: result.finalUrl };
    } catch {
      return { fetched: false, reason: 'network' };
    }
  }

  async function domainAge(registrable) {
    if (!checkDomainAge || !registrable || !registrable.includes('.')) return null;
    try {
      const registeredOn = await registrationDate(registrable, Math.min(timeoutMs, 5000));
      return registeredOn ? { registeredOn: registeredOn.toISOString(), signal: ageSignal(registeredOn) } : null;
    } catch {
      return null;
    }
  }

  // url and details are both optional, but the controller requires one.
  async function inspect({ url, details }) {
    const signals = [];
    let host = '';
    let registrable = '';
    let page = { fetched: false, reason: 'no_address' };
    let domain = null;

    if (url) {
      const address = analyzeUrl(url);
      host = address.host;
      registrable = address.registrable;
      signals.push(...address.signals);

      const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':');
      [page, domain] = await Promise.all([
        readPage(url),
        isIp ? null : domainAge(registrable),
      ]);

      // A link that lands on a different website than the one it shows.
      if (page.fetched && page.finalUrl) {
        const landed = splitHost(new URL(page.finalUrl).hostname).registrable;
        if (landed && landed !== registrable) {
          signals.push({
            id: 'redirects-elsewhere',
            severity: 'medium',
            title: 'The link leads to a different website',
            detail: `The address says "${registrable}" but the page that opens is on "${landed}". Judge the shop you land on, not the link.`,
          });
        }
      }
      if (domain?.signal) signals.push(domain.signal);
    }

    // Check the wording of what the shopper pasted and of the page itself,
    // reporting each kind of warning once.
    const wording = analyzeText([details, page.facts?.title, page.facts?.textSample].filter(Boolean).join('\n'));
    for (const signal of wording) {
      if (!signals.some((existing) => existing.id === signal.id)) signals.push(signal);
    }

    return {
      host,
      registrable,
      page,
      domain: domain ? { registeredOn: domain.registeredOn } : null,
      signals,
      automaticRisk: riskFromSignals(signals),
    };
  }

  return {
    inspect,
    readPage,
    canReadPages: () => Boolean(readPages),
  };
}
