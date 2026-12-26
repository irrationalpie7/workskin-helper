import type { MarkedExtension } from 'marked';

/**
 * Put in smart quotes, ellipses, and en/em dashes.
 *
 * Copied from
 * https://github.com/calculuschild/marked-smartypants-lite so I can
 * add types and don't get marked.js version inconsistency errors
 */
export function markedSmartypantsLite(): MarkedExtension {
  return {
    tokenizer: {
      inlineText(src) {
        // don't escape inlineText
        const cap = this.rules.inline.text.exec(src);

        /* istanbul ignore next */
        if (!cap) {
          // should never happen
          return;
        }

        const text = cap[0]
          // em-dashes
          .replace(/---/g, '\u2014')
          // en-dashes
          .replace(/--/g, '\u2013')
          // opening singles
          // oxlint-disable-next-line no-useless-escape
          .replace(/(^|[-\u2014/(\[{"\s])'/g, '$1\u2018')
          // closing singles & apostrophes
          .replace(/'/g, '\u2019')
          // opening doubles
          // oxlint-disable-next-line no-useless-escape
          .replace(/(^|[-\u2014/(\[{\u2018\s])"/g, '$1\u201c')
          // closing doubles
          .replace(/"/g, '\u201d')
          // ellipses
          .replace(/\.{3}/g, '\u2026');

        return {
          type: 'text',
          raw: cap[0],
          text,
        };
      },
    },
  };
}
