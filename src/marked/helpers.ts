import type {
  Token,
  Lexer,
  Parser,
  Tokens,
  RendererExtension,
  TokenizerExtension,
} from 'marked';

export interface TypedToken<T extends string = string> {
  readonly type: T;
  raw: string;
  tokens?: Token[];
}

/**
 * Configuration for an extension which can construct and/or render a
 * token of type T.
 */
export interface MarkedExtension<
  Type extends string,
  T extends TypedToken<Type> = TypedToken<Type>,
> {
  readonly type: Type;
  readonly level: 'block' | 'inline';
  readonly start: (src: string) => number | void;
  readonly tokenizer: (
    src: string,
    lexer: Lexer,
    tokens: Token[],
  ) => T | undefined;
  readonly renderer: (
    token: T,
    parser: Parser,
  ) => string | false | undefined;
  readonly childTokens?: readonly string[];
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
    childTokens: childTokens ? [...childTokens] : undefined,
  };
}

export function peekPara(src: string): string {
  return src.split(/\n\s*\n/, 1)[0]!;
}

/** Capture as many spaces as possible, ending in a newline */
export function captureSpace(src: string, tokens: Token[]): string {
  const spaceMatch = src.match(/^\s*\n/);
  if (!spaceMatch) {
    return src;
  }
  const space: Tokens.Space = {
    type: 'space',
    raw: spaceMatch[0],
  };
  tokens.push(space);
  return src.substring(space.raw.length);
}

export const skip: RendererExtension = {
  name: 'skip',
  renderer: () => '',
};

export const raw: RendererExtension = {
  name: 'raw',
  renderer: (token) => token.raw,
};

export const rawText: RendererExtension = {
  name: 'rawText',
  renderer: (token) => token.text ?? '',
};

type SupportedTags = 'p' | 'div' | 'span' | 'h3';

export interface Tag<
  T extends SupportedTags,
> extends TypedToken<'genericTag'> {
  /* tagToken must be able to tell whether `tag` is an inline element */
  readonly tag: T;
  /* whether the tag's tokens should be parsed as inline or block tokens */
  readonly inlineContents: boolean;
  readonly class?: string;
  readonly attributes: Record<string, string>;
}

export function tagToken<T extends SupportedTags>(
  token: Partial<Tag<T>> & Pick<Tag<T>, 'tag'>,
): Tag<T> {
  return {
    ...token,
    tag: token.tag ?? 'div',
    raw: token.raw ?? '',
    tokens: token.tokens ?? [],
    type: 'genericTag',
    inlineContents: token.tag !== 'div',
    attributes: token.attributes ?? {},
  };
}

export const genericTag: RendererExtension = {
  name: 'genericTag',
  renderer(t) {
    const token = t as Tag<SupportedTags>;
    if (token.class) {
      token.attributes['class'] = token.class;
    }
    const attributes = Object.entries(token.attributes)
      .filter(
        ([attr, value]) =>
          // a-z or -
          attr.match(/^[a-z-]+$/) &&
          value !== undefined &&
          value !== 'false' &&
          // No quotes or newlines
          value.match(/^[^"\n]*$/),
      )
      .map(([attr, value]) =>
        value === 'true' ? attr : `${attr}="${value}"`,
      )
      .join(' ');
    const spacer = attributes ? ' ' : '';
    return `<${token.tag}${spacer}${attributes}>${token.inlineContents ? this.parser.parseInline(token.tokens ?? []) : this.parser.parse(token.tokens ?? [])}</${token.tag}>`;
  },
};

export function printToken(token: Token | undefined): string {
  if (!token) {
    return '`undefined {}`';
  }
  const type = token.type.substring(0, 4);
  // @ts-expect-error Token.Br doesn't have tokens
  const tokens: Token[] = token.tokens ?? [];

  if (tokens.length > 0) {
    return `${type} { rawLength: ${token.raw.length}, tokens: [${(
      tokens ?? []
    )
      .map((t: Token) => t.type)
      .join(', ')}] }`;
  }
  const rawIsh = token.raw.trim().replaceAll('\n', ' / ');
  const truncAmt = 20;
  const trunc =
    rawIsh.length < truncAmt + 3
      ? rawIsh
      : `${rawIsh.substring(0, truncAmt)}...`;
  return `${type} { rawLength: ${token.raw.length}, raw: "${trunc}" }`;
}
