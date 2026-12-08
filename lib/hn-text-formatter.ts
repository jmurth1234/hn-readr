const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&#x27;': "'",
  '&#x2F;': '/',
  '&#x60;': '`',
  '&#x3D;': '=',
  '&nbsp;': ' ',
  '&mdash;': '—',
  '&ndash;': '–',
  '&hellip;': '…',
  '&lsquo;': '‘',
  '&rsquo;': '’',
  '&ldquo;': '“',
  '&rdquo;': '”',
};

const HTML_ENTITY_REGEX = /&[a-zA-Z0-9#]+;/g;
export function decodeHtmlEntities(text: string): string {
  const decodeEntity = (entity: string): string => {
    const mapped = ENTITY_MAP[entity];
    if (mapped !== undefined) {
      return mapped;
    }

    const decimalMatch = entity.match(/^&#(\d+);$/);
    if (decimalMatch) {
      const codePoint = Number(decimalMatch[1]);
      if (Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff) {
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return entity;
        }
      }
    }

    const hexMatch = entity.match(/^&#x([0-9a-fA-F]+);$/);
    if (hexMatch) {
      const codePoint = Number.parseInt(hexMatch[1], 16);
      if (Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff) {
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return entity;
        }
      }
    }

    return entity;
  };

  // Decode repeatedly to handle cases like "&amp;#39;" => "&#39;" => "'"
  let output = text;
  for (let i = 0; i < 3; i++) {
    const decoded = output.replace(HTML_ENTITY_REGEX, decodeEntity);
    if (decoded === output) {
      break;
    }
    output = decoded;
  }

  return output;
}

/** HN sends a small HTML fragment. Keep links and emphasis as native text spans. */
export function textRuns(html: string) {
  const runs: { text: string; link?: string; bold: boolean; italic: boolean; code: boolean }[] = [];
  const active = new Set<string>();
  let link: string | undefined;
  function append(text: string) {
    runs.push({
      text,
      link,
      bold: active.has('b') || active.has('strong'),
      italic: active.has('i') || active.has('em'),
      code: active.has('code') || active.has('pre'),
    });
  }
  for (const part of html.match(/<[^>]+>|[^<]+|</g) ?? []) {
    const tag = part.match(/^<(\/?)(\w+)/);
    if (!tag) {
      append(decodeHtmlEntities(part));
      continue;
    }
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      active.delete(name);
      if (name === 'a') link = undefined;
    } else if (name === 'a') {
      link = decodeHtmlEntities(part.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] ?? '');
      if (!/^https?:\/\//i.test(link)) link = undefined;
    } else if (name === 'br' || name === 'p') {
      append(name === 'p' ? '\n\n' : '\n');
    } else {
      active.add(name);
    }
  }
  return runs;
}

export function htmlToPreviewText(html: string) {
  const labeled = html.replace(/(<a\b[^>]*href=["']([^"']+)["'][^>]*>)<\/a>/gi, '$1$2</a>');
  return textRuns(labeled)
    .map((run) => run.text)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
