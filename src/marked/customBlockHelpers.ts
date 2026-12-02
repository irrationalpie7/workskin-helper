import type {
  Token,
  Lexer,
  TokenizerAndRendererExtension,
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

export interface RawBlock {
  attributes: Record<string, string>;
  innerText: string;
  rawText: string;
}

/* [chat pov="alias1" alias1="Name 1"] ... [/chat] */
export function captureBlock(tag: string, src: string): RawBlock | null {
  if (!isValid(tag)) {
    console.log(`Attempted to construct match for invalid tag: ${tag}`);
    return null;
  }
  // Opening tag, with non-greedy attributes
  const startRegex = new RegExp(`^\\[${tag}(|( .*?))\\]`);
  const openTag = src.match(startRegex)?.[0];
  if (!openTag) {
    return null;
  }
  const attributes = parseAttributes(openTag);

  const openingRegex = new RegExp(`\\[${tag}(|( .*?))\\]`);
  const endingRegex = new RegExp(`\\[/${tag}\\]`);
  function rawLength(src: string, offset: number, numOpen: number): number {
    const remainder = src.slice(offset);
    const nextStart = remainder.match(openingRegex);
    const nextStartOffset =
      nextStart?.index === undefined
        ? Number.POSITIVE_INFINITY
        : offset + nextStart.index + nextStart[0].length;
    const end = remainder.match(endingRegex);
    const nextEndOffset =
      end?.index === undefined ? -1 : offset + end.index + end[0].length;
    if (nextEndOffset < 0) {
      console.log(`missing end tag! ([/${tag}])`);
      return -1;
    }
    if (nextStartOffset < nextEndOffset) {
      return rawLength(src, nextStartOffset, numOpen + 1);
    }
    if (numOpen > 1) {
      return rawLength(src, nextEndOffset, numOpen - 1);
    }
    return nextEndOffset;
  }
  const rawTextLength = rawLength(src, openTag.length, 1);
  if (rawTextLength < 0) {
    return null;
  }
  return {
    attributes,
    rawText: src.slice(0, rawTextLength),
    innerText: src.slice(openTag.length, rawTextLength - tag.length - 3),
  };
}

function isValid(tag: string): boolean {
  const validTagRule = /^[a-z]+$/i;
  const match = validTagRule.exec(tag);
  return !!match;
}

export function possibleTag(test: string): string | null {
  const validTagOpener = /^\[([a-z]+)(| .*?)\]/i;
  const match = test.match(validTagOpener);
  if (!match) {
    return null;
  }
  return match[1]!;
}

function parseAttributes(openingTag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  // quotes can't contain " (non-greedy)
  const attrRegex = /\s([a-zA-Z0-9_]*)="(.*?)"/gs;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(openingTag)) !== null) {
    attrs[match[1]!] = match[2]!;
  }
  return attrs;
}

interface CustomBlockOptions {
  blockName: string;
  lex?: (src: string, lexer: Lexer) => Token[];
  renderWrapper?: { start: string; end: string };
}

export function customBlock({
  blockName,
  lex,
  renderWrapper = { start: `<div class="${blockName}">`, end: "</div>" },
}: CustomBlockOptions): TokenizerAndRendererExtension {
  if (!isValid(blockName)) {
    throw new Error(`Invalid block name: ${blockName}`);
  }
  return {
    name: blockName,
    level: "block",
    start(src: string) {
      return src.match(new RegExp(`\\[${blockName}[ \]]`, "i"))?.index;
    },
    tokenizer(src: string) {
      const rawBlock = captureBlock(blockName, src);
      if (!rawBlock) {
        return undefined;
      }
      const { rawText, attributes, innerText } = rawBlock;
      const token: Token = {
        // Additional custom properties
        ...attributes,
        // Overwrite parsed attrs with required ones
        text: innerText,
        type: blockName,
        raw: rawText,
      };
      // process nested blocks
      if (lex) {
        token.tokens = lex(innerText, this.lexer);
      } else {
        token.tokens = this.lexer.blockTokens(token.text);
      }
      return token;
    },
    renderer(token) {
      return `${renderWrapper.start}${this.parser.parse(token.tokens ?? [])}\n${renderWrapper.end}\n`;
    },
  };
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
  tag: string;
  class?: string;
}

export function tagToken(token: Partial<Tag>): Tag {
  return {
    ...token,
    tag: token.tag ?? "div",
    raw: token.raw ?? "",
    tokens: token.tokens ?? [],
    type: "genericTag",
  };
}

export const genericTag: RendererExtension = {
  name: "genericTag",
  renderer(token) {
    const className = token.class ? ` class="${token.class}"` : "";
    return `<${token.tag}${className}>${this.parser.parse(token.tokens ?? [])}</${token.tag}>`;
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
