import { type MarkedExtension } from 'marked';

import { chatExtension } from './chat';
import { customBlock } from './customBlockHelpers';
import { genericTag, raw, skip, rawText } from './helpers';

export const markedOptions = {
  // TODO: still not sure what 'silent' does
  silent: true,
  extensions: [
    skip,
    raw,
    genericTag,
    rawText,
    customBlock({
      blockName: 'screenshot',
      renderWrapper: {
        start:
          '<figure class="screenshot">\n  <figcaption><b>Screenshot:</b></figcaption>\n  <blockquote>\n',
        end: '  </blockquote>\n</figure>',
      },
    }),
  ],
};

export const markedExtensions: MarkedExtension[] = [chatExtension];
