import { type Token, type Tokens } from 'marked';

import { captureBlock, possibleTag } from '../customBlockHelpers';
import {
  peekPara,
  captureSpace,
  type MarkedExtension,
  type TypedToken,
  tagToken,
  type Tag,
} from '../helpers';
import { peekImage } from '../img/image.ts';
import type { Message } from './message.ts';
import {
  type Metadata,
  lookUpOrSetAlias,
  parseMetadata,
} from './metadata';

interface Chat extends TypedToken<'chat'> {
  readonly metadata: Metadata;
  readonly tokens: Token[];
  readonly header: Tokens.Heading;
}

interface RawWho {
  readonly who: string;
  readonly replyId: string | undefined;
  readonly raw: string;
}

const captureMessageWho = (line: string): RawWho => {
  // who[id]:
  const whoMatch = line.match(
    /^((?<who>[^:]*?)(\[(?<replyId>.*?)])?:)?(\s*\n)?/,
  );
  if (!whoMatch) {
    return { who: '', replyId: undefined, raw: '' };
  }
  const who = whoMatch?.groups?.who ?? '';
  const replyId = whoMatch?.groups?.replyId;
  const raw = whoMatch?.[0] ?? '';
  if (replyId) {
    return { who, replyId, raw };
  }
  // who: (no [id])
  if (
    /https?$/.test(who) &&
    line.substring(raw.length).startsWith('//')
  ) {
    // https://... should not be treated as 'sent by' the character 'http'
    return { who: '', replyId: undefined, raw: '' };
  }
  return { who, replyId, raw };
};

const getRawMessageText = (remainder: string, src: string) => {
  const tag = possibleTag(remainder);
  if (tag) {
    const maybeBlock = captureBlock(tag, src);
    if (maybeBlock) {
      return maybeBlock.rawText;
    }
  }
  return remainder;
};

/**
 * Capture html or md image, if any, including any extra spacing
 * before the image
 *
 * @param text
 * @returns
 */
const captureImage = (text: string): Tag<'span'> | undefined => {
  // message-pre-processing
  const rawImage = peekImage(text);
  if (!rawImage) {
    return;
  }
  const image = tagToken({
    tag: 'span',
    raw: rawImage,
    class: 'texting-image',
    tokens: [],
    // FIXME: adjust this potentially? mainly we want to make
    // sure CSS overrides it, this is just the no-CSS backup
    attributes: { width: '225' },
    // FIXME: not sure how to encode "remove the height I mean it"?
  });
  return image;
};

/**
 * Detect the chat's messages (info lines are treated as messages sent
 * by "info" alias for now)
 *
 * @returns Updated `src` string, and boolean `done` (true if the chat
 *   has been fully parsed)
 */
const captureMessage = ({
  src,
  tokens,
}: {
  src: string;
  tokens: Token[];
}): { done: boolean; src: string } => {
  if (!src.trim()) {
    return { done: true, src };
  }
  // Detect the chat's messages (info lines are treated as messages sent by "info" alias for now)
  src = captureSpace(src, tokens);
  const l = peekPara(src);
  // Break from chat if we encounter a simple hrule
  if (
    l.trim().match(/^---+$/) ||
    l.trim().match(/^===+$/) ||
    l.trim().match(/^[*][*][*]+$/)
  ) {
    return { done: true, src };
  }

  // who[id]:
  const { who, replyId, raw: rawWhoInfo } = captureMessageWho(l);
  const image = captureImage(l.substring(rawWhoInfo.length));
  const rawImage = image?.raw ?? '';
  const preLength = rawWhoInfo.length + rawImage.length;
  const messageText = getRawMessageText(
    l.substring(preLength),
    src.substring(preLength),
  );

  const message: Omit<Message, 'who'> = {
    type: 'message',
    rawWho: who,
    replyId,
    rawMessage: messageText,
    raw: rawWhoInfo + rawImage + messageText,
    tokens: [],
    // Defaults to true, must be corrected later
    newSender: true,
    image,
  };
  // Clean up
  src = src.substring(message.raw.length);
  const trailing = src.match(/^[^\n]+/)?.[0];
  // This occurs if e.g. a screenshot has a reaction emoji
  if (trailing) {
    message.raw += trailing;
    src = src.substring(trailing.length);
  }
  tokens.push(message);
  return { done: false, src };
};

const tokenizer: MarkedExtension<'chat', Chat>['tokenizer'] = (
  src,
  lexer,
) => {
  // extract header
  const headerMatch = src.match(/^(#+) (.*?)\n/);
  if (!headerMatch) {
    return;
  }
  const header: Tokens.Heading = {
    type: 'heading',
    raw: headerMatch[0],
    // FIXME: max, or some other function? maybe walk the chats later to ensure validity?
    // The more I think about this, the more I'm thinking we go back to just a regular paragraph, no header :/
    depth: Math.max(headerMatch[1]?.length ?? 1, 3),
    text: headerMatch[2]!,
    tokens: [],
  };
  lexer.inlineTokens(header.text, header.tokens);
  src = src.substring(header.raw.length);

  const chatTokens: Token[] = [];
  src = captureSpace(src, chatTokens);

  // extract metadata
  const metadataToken = parseMetadata(header.raw.trim(), src, lexer);
  if (!metadataToken) {
    // really REALLY couldn't find metadata
    return;
  }
  chatTokens.push(metadataToken);
  const chat: Chat = {
    type: 'chat',
    raw: src,
    tokens: chatTokens,
    // We'll set the metadata and messages later
    metadata: metadataToken.metadata,
    header,
  };
  src = src.substring(metadataToken.raw.length);
  src = captureSpace(src, chatTokens);

  // Detect the chat's messages (info lines are treated as messages sent by "info" alias for now)
  while (src.trim()) {
    const result = captureMessage({ src, tokens: chatTokens });
    if (result.done) {
      break;
    }
    src = result.src;
  }

  const messages = chatTokens.filter(
    (t): t is Message => t.type === 'message',
  );
  if (messages.length === 0) {
    // No senders, so none skipped
    return chat;
  }
  // Fill in skipped senders
  /** The previous sender */
  let prevAlias: string | undefined = undefined;
  /**
   * The previous id, if it was for a message which shouldn't have an
   * id
   */
  let prevReplyId: string | undefined = undefined;
  for (const message of messages) {
    const alias: string =
      message.rawWho || prevAlias || '_**MISSING SENDER**_';
    // Make `newSender` accurate (ignored for 'info')
    message.newSender = alias !== prevAlias;
    prevAlias = alias;
    // From this point on, message is Message, not Omit<Message, 'who'>
    message.who = lookUpOrSetAlias(chat.metadata, alias, lexer);
    // After this point, rawWho always has a string value
    message.rawWho = alias;
    message.replyId ??= prevReplyId;
    prevReplyId = undefined;
    if (message.rawMessage.trim()) {
      // Queue raw message for parsing
      lexer.blockTokens(message.rawMessage, message.tokens);
    } else if (message.replyId) {
      // Message has no text, but does have an id for some reason
      // Clear the id from this message, and let the next message use it
      // (this could occur if newlines are accidentally added between the `alias[id]:` and the message text)
      prevReplyId = message.replyId;
      message.replyId = undefined;
    }
    if (message.image?.raw) {
      lexer.inlineTokens(message.image.raw, message.image.tokens);
    }
  }
  // Now that "who" exists, set up replies:
  const messagesById = Object.fromEntries(
    messages.filter((m) => !!m.replyId).map((m) => [m.replyId!, m]),
  );
  for (const message of messages) {
    if (message.replyId && message.replyId.startsWith('reply-')) {
      const reply =
        messagesById[message.replyId.substring('reply-'.length)];
      // If reply is undefined at this point, that means there's an invalid replyId
      if (!reply) {
        continue;
      }
      message.reply = {
        ...reply,
        who: { ...reply.who!, inner: true },
        asReply: true,
        tokens: [],
      };
      // queue reply for parsing
      lexer.blockTokens(
        message.reply.rawMessage,
        message.reply.tokens,
      );
    }
  }
  // skip messages with only "who" info
  chatTokens
    .filter(
      (t) => t.type === 'message' && !t.rawMessage.trim() && !t.image,
    )
    .forEach((t) => (t.type = 'skip'));
  chat.raw = chat.header.raw + chatTokens.map((t) => t.raw).join('');
  return chat;
};

export const chat: MarkedExtension<'chat', Chat> = {
  type: 'chat',
  level: 'block',
  // header followed by metadata block:
  start: (src) => src.match(/#+ .+?\n(\s*\n)(meta|pov):/gi)?.index,
  tokenizer,
  renderer: (token, parser) => {
    // FIXME: allow & fix different heading levels
    const header = tagToken({
      tag: 'h3',
      class: 'phoneheader',
      tokens: [
        {
          type: 'raw',
          raw: '<span class="hiddeninfo">Chat with: </span>',
        },
        ...token.header.tokens,
      ],
    });
    return `<div class="phone">\n  ${parser.parse([header])}\n  <div class="messages">\n${parser.parse(token.tokens)}\n  </div>\n</div>\n`;
  },
};
