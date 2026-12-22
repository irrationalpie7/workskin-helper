import type { Token, Tokens, Lexer } from "marked";
import { captureBlock, possibleTag } from "../customBlockHelpers";
import {
  peekPara,
  captureSpace,
  type MarkedExtension,
  type TypedToken,
  tagToken,
} from "../helpers";
import type { Message } from "./message.ts";
import { type Metadata, chatMeta } from "./metadata";
import type { Who } from "./who";
import { parseImage, type Image } from "../img/image.ts";

function lookUpOrSetAlias(
  metadata: Metadata,
  alias: string,
  lexer: Lexer,
): Who {
  if (metadata.alias[alias]) {
    return metadata.alias[alias];
  }
  const normAlias = Object.keys(metadata.alias).find(
    (k) => k.toLocaleLowerCase() === alias.toLocaleLowerCase(),
  );
  if (normAlias && metadata.alias[normAlias]) {
    return { ...metadata.alias[normAlias] };
  }

  // Create missing alias
  const token: Who = {
    raw: alias,
    type: "who",
    tokens: [],
  };
  lexer.inline(token.raw, token.tokens);
  metadata.alias[alias] = token;
  return token;
}

interface Chat extends TypedToken<"chat"> {
  metadata: Metadata;
  tokens: Token[];
  header: Tokens.Heading;
}

const captureMessageWho = (
  line: string,
): { who: string; replyId: string | undefined; raw: string } => {
  // who[id]:
  const whoMatch = line.match(
    /^((?<who>[^:]*?)(\[(?<replyId>.*?)])?:)?(\s*\n)?/,
  );
  if (!whoMatch) {
    return { who: "", replyId: undefined, raw: "" };
  }
  const who = whoMatch?.groups?.who ?? "";
  const replyId = whoMatch?.groups?.replyId;
  const raw = whoMatch?.[0] ?? "";
  if (replyId) {
    return { who, replyId, raw };
  }
  // who: (no [id])
  if (/https?$/.test(who) && line.substring(raw.length).startsWith("//")) {
    // https://... should not be treated as 'sent by' the character 'http'
    return { who: "", replyId: undefined, raw: "" };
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
 * Capture html or md image, if any, including any extra spacing before the image
 * @param text
 * @returns
 */
const captureImage = (text: string): Image | undefined => {
  // message-pre-processing
  const space = text.match(/^\s*/)![0];
  const maybeImage = text.substring(space.length);
  const image = parseImage(maybeImage);
  if (!image) {
    return;
  }
  // FIXME: adjust this potentially? mainly we want to make
  // sure CSS overrides it, this is just the no-CSS backup
  image.attributes["width"] = "225";
  image.attributes["height"] = undefined;
  // Now that we've incorporated the space text, if any, we can forget about it
  image.raw = `${space}${image.raw}`;
  return image;
};

/**
 * Detect the chat's messages (info lines are treated as messages sent by "info" alias for now)
 *
 * @returns updated `src` string, and boolean `done` (true if the chat has been fully parsed)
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
  const rawImage = image?.raw ?? "";
  const preLength = rawWhoInfo.length + rawImage.length;
  const messageText = getRawMessageText(
    l.substring(preLength),
    src.substring(preLength),
  );

  const message: Omit<Message, "who"> = {
    type: "message",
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

const tokenizer: MarkedExtension<"chat", Chat>["tokenizer"] = (src, lexer) => {
  // extract header
  const headerMatch = src.match(/^(#+) (.*?)\n/);
  if (!headerMatch) {
    return;
  }
  const header: Tokens.Heading = {
    type: "heading",
    raw: headerMatch[0],
    // FIXME: max, or some other function? maybe walk the chats later to ensure validity?
    depth: Math.max(headerMatch[1]?.length ?? 1, 3),
    text: headerMatch[2]!,
    tokens: [],
  };
  lexer.inline(header.text, header.tokens);
  src = src.substring(header.raw.length);

  const chat: Chat = {
    type: "chat",
    raw: src,
    tokens: [],
    // We'll set the metadata and messages later
    metadata: undefined as unknown as Metadata,
    header,
  };
  src = captureSpace(src, chat.tokens);

  // extract metadata
  const metaIndex = chatMeta.start(src);
  if (metaIndex !== 0) {
    // unable to find metadata, so return.
    // FIXME: allow re-using metadata from other (same-name?) chat?
    return;
  }
  const metadataToken = chatMeta.tokenizer(src, lexer, chat.tokens);
  if (!metadataToken) {
    // really REALLY couldn't find metadata
    return;
  }
  chat.tokens.push(metadataToken);
  chat.metadata = metadataToken.metadata;
  src = src.substring(metadataToken.raw.length);
  src = captureSpace(src, chat.tokens);

  // Detect the chat's messages (info lines are treated as messages sent by "info" alias for now)
  while (src.trim()) {
    const result = captureMessage({ src, tokens: chat.tokens });
    if (result.done) {
      break;
    }
    src = result.src;
  }

  const messages = chat.tokens.filter(
    (t): t is Message => t.type === "message",
  );
  if (messages.length === 0) {
    // No senders, so none skipped
    return chat;
  }
  // Fill in skipped senders
  /** The previous sender */
  let prevAlias: string | undefined = undefined;
  /** The previous id, if it was for a message which shouldn't have an id */
  let prevReplyId: string | undefined = undefined;
  for (const message of messages) {
    const alias: string = message.rawWho || prevAlias || "_**MISSING SENDER**_";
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
  }
  // Now that "who" exists, set up replies:
  const messagesById = Object.fromEntries(
    messages.filter((m) => !!m.replyId).map((m) => [m.replyId!, m]),
  );
  for (const message of messages) {
    if (message.replyId && message.replyId.startsWith("reply-")) {
      const reply = messagesById[message.replyId.substring("reply-".length)];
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
      lexer.blockTokens(message.reply.rawMessage, message.reply.tokens);
    }
  }
  // skip messages with only "who" info
  chat.tokens
    .filter((t) => t.type === "message" && !t.rawMessage.trim())
    .forEach((t) => (t.type = "skip"));
  chat.raw = chat.header.raw + chat.tokens.map((t) => t.raw).join("");
  return chat;
};

export const chat: MarkedExtension<"chat", Chat> = {
  type: "chat",
  level: "block",
  // header followed by metadata block:
  start: (src) => src.match(/#+ .+?\n(\s*\n)(meta|pov):/gi)?.index,
  tokenizer,
  renderer: (token, parser) => {
    // FIXME: allow & fix different heading levels
    const header = tagToken({
      tag: "h3",
      class: "phoneheader",
      tokens: [
        {
          type: "raw",
          raw: '<span class="hiddeninfo">Chat with: </span>',
        },
        ...token.header.tokens,
      ],
    });
    return `<div class="phone">\n  ${parser.parse([header])}\n  <div class="messages">\n${parser.parse(token.tokens)}\n  </div>\n</div>\n`;
  },
};
