import { Marked } from "marked";
import { markedEmoji } from "marked-emoji";

import type { Token, Lexer } from "marked";
import { EMOJI } from "./emoji";
import { customBlock } from "./customBlockHelpers";
import { genericTag, printToken, raw, skip } from "./helpers";
import { chatExtensions } from "./chat";

/* see https://marked.js.org/using_pro#extensions */

function dummyProcess(src: string, lexer: Lexer): Token[] {
  const tokens = lexer.blockTokens(src);
  console.log(
    tokens
      .filter((t) => t.type !== "space")
      .map((t) => printToken(t))
      .join("\n"),
  );
  return tokens;
}

let parser: Marked<string, string> | undefined;
function setUpParser(): Marked<string, string> {
  if (parser) {
    return parser;
  }
  const marker = new Marked({
    silent: true,
    extensions: [
      skip,
      raw,
      genericTag,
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
  });

  const options = {
    emojis: EMOJI,
    renderer: (token: { emoji: string }) => token.emoji,
  };
  marker.use(markedEmoji(options));
  marker.use({ extensions: chatExtensions });

  parser = marker;
  return marker;
}

export async function parse(text: string): Promise<string> {
  const p = setUpParser().parse(text);
  if (typeof p === "string") {
    return p;
  }
  // fixme: await?
  return p;
}
