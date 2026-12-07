import type {
  Token,
  Lexer,
  Parser,
  Tokens,
  RendererExtension,
  TokenizerExtension,
} from "marked";

export interface TypedToken<T extends string = string> {
  type: T;
  raw: string;
  tokens?: Token[];
}

/**
 * Configuration for an extension which can construct and/or
 * render a token of type T.
 */
export interface MarkedExtension<
  Type extends string,
  T extends TypedToken<Type> = TypedToken<Type>,
> {
  type: Type;
  level: "block" | "inline";
  start: (src: string) => number | void;
  tokenizer: (src: string, lexer: Lexer, tokens: Token[]) => T | undefined;
  renderer: (token: T, parser: Parser) => string | false | undefined;
  childTokens?: string[];
}

export function convertExtension<
  Type extends string,
  T extends TypedToken<Type>,
>({
  type,
  level,
  start,
  tokenizer,
  renderer,
  childTokens,
}: MarkedExtension<Type, T>): TokenizerExtension & RendererExtension {
  return {
    name: type,
    level,
    start,
    tokenizer(src, tokens) {
      return tokenizer(src, this.lexer, tokens);
    },
    renderer(token) {
      if (token.type !== type) {
        return;
      }
      return renderer(token as T, this.parser);
    },
    childTokens,
  };
}

export function peekPara(src: string): string {
  return src.split(/\n\s*\n/, 1)[0]!;
}

export function captureSkip(
  src: string,
  tokens: Token[],
  raw = src.split("\n", 1)[0],
): string {
  if (!raw) {
    return src;
  }
  tokens.push({ type: "skip", raw });
  return src.substring(raw.length);
}

/** Capture as many spaces as possible, ending in a newline */
export function captureSpace(src: string, tokens: Token[]): string {
  const spaceMatch = src.match(/^\s*\n/);
  if (!spaceMatch) {
    return src;
  }
  const space: Tokens.Space = {
    type: "space",
    raw: spaceMatch[0],
  };
  tokens.push(space);
  return src.substring(space.raw.length);
}

export const skip: RendererExtension = {
  name: "skip",
  renderer: () => "",
};

export const raw: RendererExtension = {
  name: "raw",
  renderer: (token) => token.raw,
};

export interface Tag extends TypedToken<"genericTag"> {
  /* tagToken must be able to tell whether `tag` is an inline element */
  tag: "p" | "div" | "span" | "h3";
  /* whether the tag's tokens should be parsed as inline or block tokens */
  inline: boolean;
  class?: string;
}

export function tagToken(token: Partial<Tag>): Tag {
  return {
    ...token,
    tag: token.tag ?? "div",
    raw: token.raw ?? "",
    tokens: token.tokens ?? [],
    type: "genericTag",
    inline: token.tag === "span" || token.tag === "h3",
  };
}

export const genericTag: RendererExtension = {
  name: "genericTag",
  renderer(token) {
    const className = token.class ? ` class="${token.class}"` : "";
    return `<${token.tag}${className}>${token.inline ? this.parser.parseInline(token.tokens ?? []) : this.parser.parse(token.tokens ?? [])}</${token.tag}>`;
  },
};

export function printToken(token: Token | undefined): string {
  if (!token) {
    return "`undefined {}`";
  }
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
