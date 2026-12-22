import { type MarkedExtension } from "marked";

import { customBlock } from "./customBlockHelpers";
import { genericTag, raw, skip } from "./helpers";
import { chatExtensions } from "./chat";
import { imageExtension } from "./img/image";

export const markedOptions = {
  silent: true,
  extensions: [
    skip,
    raw,
    genericTag,
    // Override default image extension so that we can change img attributes
    imageExtension,
    customBlock({ blockName: "chatTwo" /*lex: dummyProcess*/ }),
    customBlock({
      blockName: "screenshot",
      renderWrapper: {
        start:
          '<figure class="screenshot">\n  <figcaption><b>Screenshot:</b></figcaption>\n  <blockquote>\n',
        end: "  </blockquote>\n</figure>",
      },
    }),
  ],
};

export const markedExtensions: MarkedExtension[] = [
  { extensions: chatExtensions },
];
