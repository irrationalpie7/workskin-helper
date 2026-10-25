import { Marked } from "marked";
import { markedEmoji } from "marked-emoji";

import type { Token, Lexer } from "marked";
import { EMOJI } from "./emoji";
import { customBlock, genericBlock, skip } from "./customBlockHelpers";
import { chatExtensions } from "./chat";

/* see https://marked.js.org/using_pro#extensions */

function printToken(token: Token): string {
  const type = token.type.substring(0, 4);
  // @ts-expect-error Token.Br doesn't have tokens
  const tokens: Token[] = token.tokens ?? [];

  if ((tokens ?? []).length > 0) {
    return `${type} { rawLength: ${token.raw.length}, tokens: [${(tokens ?? [])
      .map((t: Token) => t.type)
      .join(", ")}] }`;
  }
  const rawIsh = token.raw.trim().replaceAll("\n", " / ");
  const truncAmt = 20;
  const trunc =
    rawIsh.length < truncAmt + 3
      ? rawIsh
      : `${rawIsh.substring(0, truncAmt)}...`;
  return `${type} { rawLength: ${token.raw.length}, raw: "${trunc}" }`;
}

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

export const marker = new Marked({
  silent: true,
  extensions: [
    skip,
    genericBlock,
    customBlock({ blockName: "chatTwo" /*lex: dummyProcess*/ }),
    customBlock({
      blockName: "screenshot",
      renderWrapper: {
        start:
          '<figure class="screenshot"><figcaption><b>Screenshot:</b></figcaption><blockquote>',
        end: "</blockquote></figure>",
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

// FIXME: quick test
const test = `[chatTwo pov="a"]# accurate heading

pov:a
a:Alabama
b:Bureaucracy

info: lsdkfldj

a: lsdkjfdl pov

b: lsdkjflkdj not pov

a: sldkjfdlj
- sldkfjd
- sldkjfdlk
- lskdjfls

: sldkjfdlk [:red-heart: react]

lsdkjfdsl

[screenshot]

[chatTwo pov="a"]# yolo
meta:
pov:a

mwahahahah
[/chatTwo]

[/screenshot]

b: lskjfldskfjd

:[pov: b] [heading goodbye]

info: lsdkfldj

a: not-pov
lakjdslfkdjlkjfdlkd

\`\`\`
code hi
hi code
\`\`\`

b: pov
[/chatTwo]`;
// console.log("Parsing test:");
// console.log(test);
console.log(marker.parse(test));
