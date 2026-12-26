import { marked, type Token } from 'marked';

/**
 * Find the raw text of an upcoming image, if one exists.
 *
 * @param src The text to check
 * @returns
 */
export function peekImage(src: string): string | undefined {
  // Get a single possibly multiline section (but with no double-newlines)
  const smaller = src
    .trim()
    .split(/\n\s*\n/)[0]!
    .trim();

  // Try parsing html, this is an img with no closing block
  const htmlImageRegex = /^\s*<img(\s+[a-z]+=".*?")*\s*\/>/;
  const match = src.match(htmlImageRegex);
  if (match) {
    return match[0];
  }

  // Try parsing markdown
  // Allegedly marked.lexer doesn't accumulate tokens,
  // so I think we can use it for peeking?
  const outer: Token[] = marked.lexer(smaller);
  if (!outer[0] || outer[0].type !== 'paragraph') {
    return;
  }
  const inner = outer[0].tokens;
  if (!inner?.[0] || inner[0].type !== 'image') {
    return;
  }
  const spacer = src.match(/^\s+/);
  // Add back the trimmed space(s) if necessary
  return `${spacer?.[0] ?? ''}${inner[0].raw}`;
}
