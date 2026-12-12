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

function lookUpOrSetAlias(
  metadata: Metadata,
  alias: string,
  lexer: Lexer,
): Who {
  if (metadata.alias[alias]) {
    return { ...metadata.alias[alias] };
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

export const chat: MarkedExtension<"chat", Chat> = {
  type: "chat",
  level: "block",
  // header followed by metadata block:
  start: (src) => src.match(/#+ .+?\n(\s*\n)(meta|pov):/gi)?.index,
  tokenizer: (src, lexer) => {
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
      // FIXME: allow re-using metadata from other same-name chat?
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
      src = captureSpace(src, chat.tokens);
      const l = peekPara(src);
      // Break from chat if we encounter a simple hrule
      if (
        l.trim().match(/^---+$/) ||
        l.trim().match(/^===+$/) ||
        l.trim().match(/^[*][*][*]+$/)
      ) {
        break;
      }
      // who[id]:
      const whoMatch = l.match(
        /^((?<who>[^:]*?)(\[(?<replyId>.*?)\])?:)?(\s*\n)?/,
      );
      const who = whoMatch?.groups?.who ?? "";
      const replyId = whoMatch?.groups?.replyId;
      const whoPlus = whoMatch?.[0] ?? "";
      const remainder = l.substring(whoPlus.length);
      // check remainder!
      let messageText = remainder;
      const tag = possibleTag(remainder);
      if (tag) {
        // console.log(`found possible tag: ${tag} in line '${l}'`);
        // console.log(`src: \`\`\`${src}\`\`\``);
        const maybeBlock = captureBlock(tag, src.substring(whoPlus.length));
        // console.log(`${!!maybeBlock} alarm`);
        if (maybeBlock) {
          messageText = maybeBlock.rawText;
        }
      }
      // console.error(`who: ${who}, replyId: ${replyId}`);
      const message: Omit<Message, "who"> = {
        type: "message",
        rawWho: who,
        replyId,
        rawMessage: messageText,
        raw: whoPlus + messageText,
        tokens: [],
        // Defaults to true, but will be corrected later
        newSender: true,
      };
      // Clean up
      src = src.substring(message.raw.length);
      const trailing = src.match(/^[^\n]+/)?.[0] ?? "";
      // This occurs if e.g. a screenshot has a reaction emoji
      if (trailing) {
        message.raw += trailing;
        src = src.substring(trailing.length);
      }
      chat.tokens.push(message);
    }

    const messages = chat.tokens.filter(
      (t): t is Message => t.type === "message",
    );
    const messagesById = Object.fromEntries(
      messages.filter((m) => !!m.replyId).map((m) => [m.replyId!, m]),
    );
    if (messages.length === 0) {
      // No senders, so none skipped
      return chat;
    }
    // Fill in skipped senders
    let prevAlias: string | undefined = undefined;
    for (const message of messages) {
      const alias: string =
        message.rawWho || prevAlias || "_**MISSING SENDER**_";
      // Make `newSender` accurate
      message.newSender = alias !== prevAlias || alias === "info";
      prevAlias = alias;
      // From this point on, message is Message, not Omit<Message, 'who'>
      message.who = lookUpOrSetAlias(chat.metadata, alias, lexer);
      // After this point, rawWho always has a string value
      message.rawWho ??= alias;
      if (message.rawMessage.trim()) {
        // queue raw message for parsing
        lexer.blockTokens(message.rawMessage, message.tokens);
      }
    }
    // Now that "who" exists, set up replies:
    for (const message of messages) {
      if (message.replyId && message.replyId.startsWith("reply-")) {
        const reply = messagesById[message.replyId.substring("reply-".length)];
        // If reply is undefined at this point, that means there's an invalid replyId
        if (reply) {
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
    }
    // skip messages with only "who" info
    chat.tokens
      .filter((t) => t.type === "message" && !t.rawMessage.trim())
      .forEach((t) => (t.type = "skip"));
    chat.raw = chat.header.raw + chat.tokens.map((t) => t.raw).join("");
    // console.error(`'${JSON.stringify(chat.header, null, 2)}'`);
    // console.error(`'${chat.raw}'`);
    return chat;
  },
  renderer: (token, parser) => {
    // FIXME: allow & fix different heading depths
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
