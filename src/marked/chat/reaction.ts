import type { MarkedExtension, TypedToken } from "../helpers";

export const react: MarkedExtension<"react"> = {
  type: "react",
  level: "inline",
  start: (src: string) => src.match(/\[[^\]]+ react\]/i)?.index,
  tokenizer: (src, lexer) => {
    const match = src.match(/^\[([^\]]+) react\]/i);
    const raw = match?.[0];
    const inner = match?.[1];
    if (!match || !raw || !inner) {
      return undefined;
    }
    const token: TypedToken<"react"> = {
      type: "react",
      raw,
      tokens: [],
    };
    lexer.inline(inner.trim(), token.tokens);
    return token;
  },
  renderer: (token, parser) =>
    `<span class="react">${parser.parseInline(token.tokens ?? [])}</span>`,
};
