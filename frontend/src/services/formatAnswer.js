// Helpers that turn the AI's Markdown answer into pieces the answer card can
// display: a topic title plus sections such as "Key Points" or "Short Summary".
// If the AI ignores the suggested layout, everything still shows as plain text.

const cleanHeading = (text) =>
  text
    .replace(/[*_`]/g, '')
    .replace(/^topic\s*[:\-]\s*/i, '')
    .replace(/[:\s]+$/, '')
    .trim();

// Picks an icon and colour for a section based on its heading.
function kindOf(heading) {
  const text = heading.toLowerCase();
  if (/summary|recap|conclusion|takeaway|in short/.test(text)) return 'summary';
  if (/step|how to|process|method|solution/.test(text)) return 'steps';
  if (/example|real[- ]?life|real[- ]?world|analogy|everyday/.test(text)) return 'example';
  if (/term|vocabulary|glossary|definition|terminology/.test(text)) return 'terms';
  if (/key|point|important|remember|fact/.test(text)) return 'points';
  if (/explanation|overview|what is|what are|introduction|basics|idea/.test(text)) return 'explain';
  return 'other';
}

export function parseAnswer(markdown) {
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

  let parsed = sections.map((section) => ({
    heading: section.heading,
    body: section.lines.join('\n').trim(),
    kind: kindOf(section.heading),
  }));

  // Some models write a "Topic" section instead of a title. Use it as the title.
  if (!title && parsed[0] && /^topic$/i.test(parsed[0].heading) && parsed[0].body && !parsed[0].body.includes('\n')) {
    title = cleanHeading(parsed[0].body);
    parsed = parsed.slice(1);
  }

  return { title, intro: intro.join('\n').trim(), sections: parsed.filter((s) => s.heading || s.body) };
}

// A plain-text version for the Copy button, without Markdown symbols.
export function toPlainText(markdown) {
  return String(markdown ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/^\s*(```|~~~).*$/gm, '')
    .replace(/^#{1,6}\s+(.+?)\s*#*\s*$/gm, (match, heading) => heading.toUpperCase())
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)')
    .replace(/^(\s*)[*+-]\s+/gm, '$1- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
