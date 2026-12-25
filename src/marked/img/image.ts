import {
  convertExtension,
  type MarkedExtension,
  type TypedToken,
} from '../helpers';

// FIXME: look up whether there's already some extension that helps with setting image attributes? Then we wouldn't have to special-case image support.
// alternatively, do inline parsing on image text, use marked to convert that to html,
// then in renderer re-parse the html image to detect (and potentially modify) attributes

const mdImageRegex = /!\[[^\][]+\]\([^)]*\)/;
const htmlImageRegex = /<img( [^>]*)\/>/;

export interface Image extends TypedToken<'img'> {
  attributes: {
    src: string;
    alt: string;
    // other
    [attr: string]: string | undefined;
  };
}

/**
 * Convert html image to Image node.
 *
 * Note: there are more complicated ways to represent an image in
 * html, but let's assume we don't have to deal with that.
 *
 * @param src Text to convert
 * @returns Converted image node, if possible
 */
function fromHtml(src: string): Image | undefined {
  const htmlImageRegex = /^<img(\s+[a-z]+=".*?")*\s*\/>/;
  const match = src.match(htmlImageRegex);
  if (!match) {
    return undefined;
  }
  const image: Image = {
    type: 'img',
    raw: match[0],
    attributes: { src: '', alt: '' },
  };
  let attrIndex = 1;
  while (match[attrIndex]) {
    // [a-z]+="..."
    const attribute = match[attrIndex]!;
    attrIndex++;
    const eqIndex = attribute.indexOf('=');
    if (eqIndex < 1) {
      // This should never happen, but if it does, skip
      continue;
    }
    const attr = attribute.substring(0, eqIndex - 1).trim();
    const quotedValue = attribute.substring(eqIndex + 1).trim();
    const value = quotedValue.substring(1, quotedValue.length - 1);
    image.attributes[attr] = value;
  }
  return image;
}

/**
 * Convert markdown image to Image node.
 *
 * Note: there are more complicated ways to represent an image in
 * markdown, but let's assume we don't have to deal with that.
 *
 * TODO: reuse marked's image parsing somehow?
 *
 * @param src Text to convert
 * @returns Converted Image node, if possible
 */
function fromMarkdown(src: string): Image | undefined {
  const mdImageRegex = /^!\[([^\][]+)\]\(([^)]*)( ".*?")?\)/;
  const match = src.match(mdImageRegex);
  if (!match) {
    return undefined;
  }
  return {
    type: 'img',
    raw: match[0],
    attributes: {
      alt: match[1]!,
      src: match[2]!,
      ...(match[3] ? { title: match[3] } : {}),
    },
  };
}

export function parseImage(src: string) {
  return fromMarkdown(src) || fromHtml(src);
}

const image: MarkedExtension<'img', Image> = {
  type: 'img',
  level: 'inline',
  start: (src: string) => {
    const mdIndex = src.match(mdImageRegex)?.index;
    const htmlIndex = src.match(htmlImageRegex)?.index;
    if (mdIndex === undefined) {
      return htmlIndex;
    }
    if (htmlIndex === undefined) {
      return mdIndex;
    }
    return Math.min(mdIndex, htmlIndex);
  },
  tokenizer: (src) => parseImage(src),
  renderer: (token) =>
    `<img ${Object.entries(token.attributes)
      // Trim undefined attributes
      .map(([attr, value]) =>
        value === undefined ? '' : `${attr}="${value}"`,
      )
      .join(' ')} />`,
};

export const imageExtension = convertExtension(image);
