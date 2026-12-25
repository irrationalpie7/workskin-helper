import type {
  HooksObject,
  Lexer,
  RendererExtension,
  Token,
} from 'marked';

import { peekPara, type TypedToken, tagToken } from '../helpers';
import type { Who } from './who';

const groupTypes = ['all', 'group', 'private'] as const;

type ChatType = (typeof groupTypes)[number];

const validGroupTypesSet = new Set<string>(groupTypes);

// oxlint-disable-next-line no-unused-vars
function debug(m: Metadata | undefined): string {
  if (m === undefined) {
    return 'undefined';
  }
  return JSON.stringify(
    {
      type: m.type,
      pov: Array.from(m.pov),
      alias: Object.fromEntries(m.alias.entries()),
      errors: m.errors,
      unknownAliases: Array.from(m.unknownAliases),
      copyInfo: m.copyInfo,
    },
    null,
    2,
  );
}
export interface Metadata {
  /**
   * Chat type: whether to display `all` names, only non-pov names
   * (`group`), or no names (`private`)
   */
  readonly type: ChatType;
  /** Accepted pov alias(es) (lowercase) */
  readonly pov: Set<string>;
  /** Map of accepted alias(es) (lowercase) to Who token */
  readonly alias: Map<string, Who>;
  /** Errors to show in debug mode. Displayed raw. */
  readonly errors: string[];
  /** Aliases discovered while processing the chat */
  readonly unknownAliases: Set<string>;
  /** Copy info (or null if this is the original metadata) */
  readonly copyInfo: string | null;
}

export interface ChatMeta extends Required<TypedToken<'chatMeta'>> {
  readonly metadata: Metadata;
  readonly rawHeader: string;
}

/**
 * At least one of meta:|pov:|metadata:|type: must be present at the
 * start of a metadata block for it to be recognized.
 */
const metadataStart = /meta:|pov:|metadata:|type:/i;

function extractRawMetadata(
  lines: readonly string[],
  tokens: Token[],
): { meta: Record<string, string>; debugInfo?: string } {
  const rawMetadata: Record<string, string> = {};
  const metadataRegex =
    /^\s*(?<property>.*?)\s*:\s*(?<value>.*?)\s*$/;

  for (const line of lines) {
    // Stop parsing metadata if the line is structurally invalid
    const match = line.match(metadataRegex);
    const { property, value } = match?.groups ?? {};
    if (!match || !property || !value) {
      return {
        meta: rawMetadata,
        debugInfo: `invalid structure, excluded line '${line.trim()}'`,
      };
    }
    const normProp = property.toLocaleLowerCase();
    // Stop parsing the metdata if the value is 'info' (reserved alias)
    // (assume we should be parsing the chat now)
    if (normProp === 'info') {
      return {
        meta: rawMetadata,
        debugInfo: `'info' is invalid in metadata, excluded line '${line.trim()}'`,
      };
    }
    // Handle duplicate properties
    if (rawMetadata[normProp]) {
      return {
        meta: rawMetadata,
        debugInfo: `encountered duplicate property ${normProp}, excluded line '${line.trim()}'`,
      };
    }
    // Extract properties
    rawMetadata[normProp] = value;
    // Add tokens
    if (tokens.length > 0) {
      tokens.push({ type: 'br', raw: '\n' });
    }
    tokens.push({
      type: 'rawText',
      raw: line,
      text: `${normProp}: ${value}`,
    });
  }

  return { meta: rawMetadata };
}

function normalizeMetadata(
  lines: readonly string[],
  tokens: Token[],
  prevChatMetaMatch: ChatMeta | undefined,
): Metadata {
  const {
    // Get raw metadata
    meta: { type: origType, pov = '', merge, ...aliases },
    debugInfo: rawDebugInfo,
  } = extractRawMetadata(lines, tokens);
  const debugInfo: string[] = [];
  if (rawDebugInfo) {
    debugInfo.push(rawDebugInfo);
  }

  // Possibly merge
  // If merge is 'false' or the matching chat doesn't exist yet,
  // ignore previous match
  const prevChatMeta =
    merge?.toLocaleLowerCase() === 'true'
      ? prevChatMetaMatch
      : merge === undefined
        ? undefined
        : metadataMap.get(merge);
  const prevMetadata = prevChatMeta?.metadata;
  if (prevChatMeta) {
    debugInfo.push(
      `Merged with config for chat '${prevChatMeta.rawHeader}'`,
    );
  } else if (merge) {
    debugInfo.push(`No merge for '${merge}'`);
  }
  // Fall back to a normalized chat type
  const normType =
    origType?.toLocaleLowerCase() ??
    prevMetadata?.type ??
    groupTypes[0];
  const typeIsValid = validGroupTypesSet.has(normType);
  const type = typeIsValid ? (normType as ChatType) : groupTypes[0];
  if (!typeIsValid) {
    debugInfo.push(
      `type '${origType}' is invalid (should be one of ${groupTypes.join('/')}). falling back to '${type}' instead`,
    );
  }

  // Add a placeholder for the "info" keyword
  aliases['info'] = 'info';
  // Initialize merged povSet
  const povSet = pov
    ? new Set<string>([pov.toLocaleLowerCase()])
    : prevMetadata
      ? prevMetadata.pov
      : new Set<string>();
  // Merge aliases, if applicable
  const parentAliases = prevMetadata
    ? Object.fromEntries(
        Array.from(prevMetadata.alias.entries()).map(
          ([alias, { color, display }]) => [
            alias,
            `${color ?? ''}:${display}`,
          ],
        ),
      )
    : {};
  // console.log('parent', debug(prevMetadata));
  const mergedAliases = prevMetadata?.alias
    ? {
        ...parentAliases,
        ...aliases,
      }
    : aliases;
  // console.log(JSON.stringify(mergedAliases, null, 2));
  // Compute aliased "Who"s
  const aliasedWhos = new Map(
    Object.entries(mergedAliases).map(([alias, value]) => {
      // detect optional color
      const splitIndex = value.indexOf(':');
      const maybeColor = value.substring(0, splitIndex).trim();
      // TODO: there may be other color validity checks we want to add later
      const invalidColor = maybeColor.includes(' ');
      const color =
        maybeColor && !invalidColor ? maybeColor : undefined;
      const display = invalidColor
        ? value
        : // this works even if splitIndex = -1 because there's no ':'
          value.substring(splitIndex + 1).trim();

      const who: Who = {
        type: 'who',
        // This is a reference token, so it doesn't target any raw text in particular
        raw: '',
        // The display name
        display,
        color,
        // Use lexer on `display` later
        tokens: [],
        // To allow the pov character to change their name within a chat,
        // match all matches
        // FIXME: hm, this actually allows multiple aliases with the same
        // display to all be the pov, but we'd kind of need pov to be a
        // list to support multiple display names for the pov list :think:.
        // maybe alternately, povList could be a value?
        isPov:
          povSet.has(alias) ||
          povSet.has(display.toLocaleLowerCase()),
      };
      if (who.isPov) {
        povSet.add(alias);
      }
      return [alias, who];
    }),
  );
  if (povSet.size === 0) {
    debugInfo.push('warning: no pov (point-of-view character) set');
  }

  return {
    type,
    pov: povSet,
    alias: aliasedWhos,
    errors: debugInfo,
    // Unknown aliases won't be discovered until we parse the rest of
    // the chat
    unknownAliases: new Set(),
    // This is an original parsed copy (though it may not get saved in
    // the map, if it merges with a chat of the same name)
    copyInfo: null,
  };
}

const metadataMap: Map<string, ChatMeta> = new Map();

export function parseMetadata(
  header: string,
  src: string,
  lexer: Lexer,
): ChatMeta | undefined {
  const prevChatMetaMatch = metadataMap.get(header);
  const metadataStartIndex = src.match(metadataStart)?.index ?? -1;
  const tokens: Token[] = [];
  if (
    metadataStartIndex === -1 ||
    src.substring(0, metadataStartIndex).trim() !== ''
  ) {
    if (!prevChatMetaMatch) {
      // No metadata block, AND no previous match
      return undefined;
    }
    // Shallow-ish copy of prev match, but with new copyInfo
    const chatMetaToken: ChatMeta = {
      ...prevChatMetaMatch,
      metadata: {
        ...prevChatMetaMatch.metadata,
        copyInfo: `Copied from '${header}' metadata`,
      },
      raw: '',
    };
    return chatMetaToken;
  }
  if (metadataStartIndex > 0) {
    tokens.push({
      type: 'space',
      raw: src.substring(0, metadataStartIndex),
    });
    src = src.substring(metadataStartIndex);
  }

  // Discard the rest of src, since metadata will never span more than a paragraph
  src = peekPara(src);
  const firstLine = src.split('\n', 1)[0] ?? '';
  if (!metadataStart.test(firstLine)) {
    return;
  }
  const standaloneHeaders = new Set([
    'meta:',
    'metadata:',
    'chatmeta:',
  ]);
  if (standaloneHeaders.has(firstLine.toLocaleLowerCase().trim())) {
    tokens.push({
      type: 'rawText',
      raw: firstLine,
      text: firstLine.toLocaleLowerCase().trim(),
    });
    // +1 to remove the newline
    src = src.substring(firstLine.length + 1);
  }
  const lines = src.split('\n');
  const metadata = normalizeMetadata(
    lines,
    tokens,
    prevChatMetaMatch,
  );
  // console.log('extracted', debug(metadata));
  // Do lexing for "who" tokens
  for (const who of metadata.alias.values()) {
    lexer.inline(who.display, who.tokens);
  }
  const chatMetaToken: ChatMeta = {
    type: 'chatMeta',
    metadata: metadata,
    // A (debug) paragraph for the metadata
    tokens: [tagToken({ tag: 'p', tokens })],
    raw: tokens.map((t) => t.raw).join(''),
    rawHeader: header,
  };
  if (!metadataMap.get(header)) {
    metadataMap.set(header, chatMetaToken);
  }
  return chatMetaToken;
}

export const chatMeta: RendererExtension = {
  name: 'chatMeta',
  renderer(t) {
    if (t.type != 'chatMeta') {
      throw new Error('what the hell?');
    }
    const token = t as ChatMeta;
    const { errors, unknownAliases, copyInfo } = token.metadata;
    if (unknownAliases.size !== 0 && !copyInfo) {
      errors.push(
        `warning: ${unknownAliases.size} unrecognized alias(es): [${[...unknownAliases]}]`,
      );
    }

    const displayErrors = copyInfo ? [copyInfo] : errors;

    // Note:
    const errorString =
      displayErrors.length > 0
        ? `<ul>${displayErrors.map((e) => `<li>${e}</li>`).join('')}</ul>`
        : '';
    return `<div class="debug">${this.parser.parse(token.tokens)}${errorString}</div>`;
  },
};

export function lookUpOrSetAlias(
  metadata: Metadata,
  alias: string,
  lexer: Lexer,
): Who {
  const normAlias = alias.toLocaleLowerCase();
  const existing = metadata.alias.get(normAlias);
  if (existing) {
    return existing;
  }

  // Create missing alias
  const who: Who = {
    raw: '',
    display: alias,
    type: 'who',
    tokens: [],
    isPov: metadata.pov.has(normAlias),
  };
  lexer.inline(alias, who.tokens);
  metadata.alias.set(normAlias, who);
  metadata.unknownAliases.add(alias);
  return who;
}

/** A hook to clear the metadata map before parsing starts */
export const metadataHook: HooksObject = {
  preprocess(markdown: string) {
    metadataMap.clear();
    return markdown;
  },
};
