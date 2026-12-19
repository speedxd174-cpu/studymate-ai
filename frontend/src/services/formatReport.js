// Helpers that turn the AI's Markdown report into pieces the report card can
// display: a title plus sections such as "Top Picks" or "Watch-outs".
// If the AI ignores the suggested layout, everything still shows as plain text.

const cleanHeading = (text) =>
  text
    .replace(/[*_`]/g, '')
    .replace(/[:\s]+$/, '')
    .trim();

// Picks an icon and a look for a section based on its heading.
//   verdict  the short answer, shown as a highlighted panel
//   picks    a ranked table: its first row is the best pick
//   table    a side-by-side table
//   price    prices and stores
//   swap     alternatives
//   warning  things to be careful about
//   steps    a checklist of what to do next
//   ok       reassuring findings
//   reason   explanations
function kindOf(heading) {
  const text = heading.toLowerCase();
  if (/verdict|bottom line|summary|in short|conclusion/.test(text)) return 'verdict';
  if (/before you (pay|buy)|checklist|next steps|what to do/.test(text)) return 'steps';
  if (/watch|red flag|risk|caution|warning|avoid|careful/.test(text)) return 'warning';
  if (/top pick|best pick|our pick|shortlist/.test(text)) return 'picks';
  if (/alternative|instead/.test(text)) return 'swap';
  if (/price|store|where to buy|deal/.test(text)) return 'price';
  if (/side by side|spec|comparison|compared/.test(text)) return 'table';
  if (/looks fine|good sign|reassuring/.test(text)) return 'ok';
  if (/why|reason|which one|who should|still the right|choose/.test(text)) return 'reason';
  return 'other';
}

export function parseReport(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').trim().split('\n');

  let title = null;
  const intro = [];
  const sections = [];
  let current = null;
  let insideCode = false;

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) insideCode = !insideCode;

    if (!insideCode) {
      const h1 = /^#\s+(.+?)\s*#*\s*$/.exec(line);
      if (h1 && title === null && !current && intro.every((l) => !l.trim())) {
        title = cleanHeading(h1[1]);
        continue;
      }

      const h2 = /^##\s+(.+?)\s*#*\s*$/.exec(line);
      if (h2) {
        current = { heading: cleanHeading(h2[1]), lines: [] };
        sections.push(current);
        continue;
      }
    }

    (current ? current.lines : intro).push(line);
  }

  const parsed = sections
    .map((section) => ({
      heading: section.heading,
      body: section.lines.join('\n').trim(),
      kind: kindOf(section.heading),
    }))
    // The app lists the real sources itself, so drop any list the AI wrote.
    .filter((section) => !/^(sources?|references?)$/i.test(section.heading))
    .filter((section) => section.heading || section.body);

  return { title, intro: intro.join('\n').trim(), sections: parsed };
}

// The report cites search results as [2] or [1, 3]. This turns each number
// into a link to that source. The addresses come from the search results the
// server actually used, never from the AI's own text.
export function linkCitations(markdown, sources = []) {
  if (!markdown || sources.length === 0) return markdown || '';

  return markdown.replace(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\](?!\(|:)/g, (whole, numbers) => {
    const links = numbers.split(',').map((text) => {
      const number = Number.parseInt(text, 10);
      const url = sources[number - 1]?.url;
      // An address with these characters cannot be written safely in Markdown.
      if (!url || /[<>\s]/.test(url)) return null;
      return `[${number}](<${url}>)`;
    });
    return links.every(Boolean) ? links.join(' ') : whole;
  });
}

// "**Acer Aspire 7** [1]" -> "Acer Aspire 7"
const plainCell = (cell) =>
  cell
    .replace(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const splitRow = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map(plainCell);

// The product names in a report's tables, so the shopper can start tracking
// one with a single click. Reads either a table with one product per row
// ("Product | Price | ...") or one with a product per column ("Spec | A | B").
export function extractProducts(markdown, max = 6) {
  const lines = String(markdown ?? '').split('\n');
  const names = [];
  const add = (name) => {
    if (name && name.length >= 2 && name.length <= 80 && !/^(not found|n\/a|-+)$/i.test(name) && !names.includes(name)) names.push(name);
  };

  for (let index = 0; index < lines.length - 1; index += 1) {
    const isHeader = lines[index].includes('|') && /^\s*\|?\s*:?-{2,}/.test(lines[index + 1]) && lines[index + 1].includes('|');
    if (!isHeader) continue;

    const header = splitRow(lines[index]);
    if (/^(product|model|name|item|pick|option|laptop|phone)s?$/i.test(header[0])) {
      for (let row = index + 2; row < lines.length && lines[row].includes('|'); row += 1) add(splitRow(lines[row])[0]);
    } else if (/^(spec|specs|specification|feature)s?$/i.test(header[0])) {
      header.slice(1).forEach(add);
    }
  }
  return names.slice(0, max);
}

// A plain-text version for the Copy button, without Markdown symbols.
export function toPlainText(markdown) {
  return String(markdown ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/^\s*(```|~~~).*$/gm, '')
    .replace(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm, (match, heading) => heading.toUpperCase())
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(<?(https?:[^)\s>]+)>?\)/g, '$1 ($2)')
    .replace(/^(\s*)[*+-]\s+/gm, '$1- ')
    // The ruler line under a table's header (|---|---|) means nothing as text.
    .replace(/^[ \t]*\|?[ \t]*:?-{2,}[-:| \t]*$\n?/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// The report as plain text with its numbered sources underneath.
export function reportForCopying(markdown, sources = []) {
  const text = toPlainText(markdown);
  if (sources.length === 0) return text;
  const list = sources.map((source, index) => `[${index + 1}] ${source.title} - ${source.url}`).join('\n');
  return `${text}\n\nSOURCES\n${list}`;
}

// "www.hukut.com" -> "hukut.com"
export function siteName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
