import type {
  Token,
  Tokens,
  RendererExtension,
  TokenizerAndRendererExtension,
  Lexer,
} from "marked";
import {
  peekPara,
  captureBlock,
  captureSpace,
  convertExtension,
  possibleTag,
  printToken,
  type MarkedExtension,
  type TypedToken,
  tagToken,
} from "./customBlockHelpers";

interface Who extends Required<TypedToken<"who">> {
  color?: string;
  display?: string;
  inner?: boolean;
  isPov?: boolean;
}

const who: RendererExtension = {
  name: "who",
  renderer(token) {
    return `<strong class="${token.inner ? "inner " : ""} who">${this.parser.parseInline(token.tokens ?? [])}</strong>`;
  },
};

const message: RendererExtension = {
  name: "message",
  renderer(token) {
    if (token.type !== "message") {
      throw new Error("what the hell?");
    }
    const message = token as Message & { who: Who };

    if (message.rawWho.toLocaleLowerCase() === "info") {
      return `<div class="info">${this.parser.parse(message.tokens)}\n</div>\n`;
    }

    const whoTokens: Token[] = [message.who];
    if (message.asReply) {
      whoTokens.unshift({
        type: "raw",
        raw: '<span class="hiddeninfo hidden">Replying to </span><span class="decorative">⤷ </span>',
      });
    }

    // Figure out whether "who" should be part of an existing paragraph,
    // or a new paragraph.
    const empty = new Set(["space", "skip", "br"]);
    const paraIndex = message.tokens.findIndex((p) => !empty.has(p.type));
    const para = message.tokens[paraIndex];
    const whoPara =
      para && para.type === "paragraph" && !message.reply
        ? (() => {
            para.tokens = [
              ...whoTokens,
              { type: "raw", raw: '<br class="decorative"/>' },
              tagToken({ tag: "span", class: "text", tokens: para.tokens }),
            ];
            // remove the "who paragraph" from the core message tokens
            // (we'll add it back in a minute)
            message.tokens.splice(0, paraIndex + 1);
            return para;
          })()
        : tagToken({ tag: "p", tokens: whoTokens });

    // If there's anything after the "who paragraph", make sure that gets wrapped
    // in <div class="text"> </div>
    const nonEmpty = message.tokens.find((m) => !empty.has(m.type));
    if (nonEmpty) {
      message.tokens = [
        whoPara,
        tagToken({ tag: "div", class: "text", tokens: message.tokens }),
      ];
    } else {
      message.tokens.unshift(whoPara);
    }

    // Include the reply in the tokens.
    if (message.reply) {
      message.tokens.splice(1, 0, message.reply);
      // console.error(JSON.stringify(message.reply.tokens, null, 2));
      // console.error(this.parser.parse([message.reply]));
    }

    // Pick outer tag and classes based on whether the message is a reply,
    // whose pov it is, and what color the message should be.
    const tagType = message.asReply ? "blockquote" : "div";
    const classList = [message.who.isPov ? "pov" : "non-pov"];
    if (message.asReply) {
      classList.push("reply");
    }
    if (message.who.color) {
      classList.push(message.who.color);
    }
    const x = `<${tagType} class="${classList.join(" ")}">${this.parser.parse(message.tokens)}\n</${tagType}>\n`;
    if (message.reply) {
      // console.error(JSON.stringify(message.reply, null, 2));
      // console.error(x);
    }
    return x;
  },
};

const react: MarkedExtension<"react"> = {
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

interface Metadata {
  type: "all" | "group" | "private";
  pov: string;
  alias: Record<string, Who>;
  errors: string[];
}

interface ChatMeta extends TypedToken<"chatMeta"> {
  metadata: Metadata;
  povTokens: Token[];
  typeTokens: Token[];
}

function lookUpOrSetAlias(
  metadata: Metadata,
  alias: string,
  lexer: Lexer,
): Who | undefined {
  if (!alias) {
    return;
  }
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

const metadataStart = /meta:|pov:|metadata:|type:/i;

// FIXME: be better about consuming spaces & etc
const chatMeta: MarkedExtension<"chatMeta", ChatMeta> = {
  type: "chatMeta",
  level: "block",
  start: (src) => src.match(metadataStart)?.index,
  tokenizer: (src, lexer) => {
    const tokens: Token[] = [];
    src = captureSpace(src, tokens);
    src = peekPara(src);
    const firstLine = src.split("\n", 1)[0]!;
    if (!metadataStart.test(firstLine)) {
      return;
    }
    const regex = /^(.+?):(.*)(\n|$)/;
    const metadata: Metadata = {
      // We'll override the type later if it's still ''
      type: "" as Metadata["type"],
      pov: "",
      alias: {},
      errors: [],
    };
    while (src.trim()) {
      // capture the new line
      src = captureSpace(src, tokens);
      const line = src.split("\n", 1)[0]!;
      src = src.substring(line.length);

      if (line.trim() === "") {
        break;
      }

      // skip this line (this is mostly used to compute the metadata's raw text)
      tokens.push({ type: "skip", raw: line });

      const match = line.match(regex);
      const prop = match?.[1]?.trim();
      const normalizedProp = prop?.toLocaleLowerCase();
      const value = match?.[2]?.trim();
      if (normalizedProp === "meta" || normalizedProp === "metadata") {
        if (value) {
          metadata.errors.push(
            `invalid ${normalizedProp} line (should be blank): '${value}'`,
          );
        }
        continue;
      }
      if (!prop) {
        metadata.errors.push(`invalid metadata line (needs prop): '${line}'`);
        continue;
      }
      if (!value) {
        metadata.errors.push(`invalid metadata line (needs value): '${line}'`);
        continue;
      }
      const validType = new Set(["group", "all", "private"]);
      if (normalizedProp === "type") {
        const newType = value.toLocaleLowerCase();
        if (metadata.type && metadata.type !== newType) {
          metadata.errors.push(
            `conflicting 'type' values: '${metadata.type}' and '${value}'`,
          );
          continue;
        }
        if (validType.has(newType)) {
          metadata.type = newType as Metadata["type"];
          continue;
        }
        metadata.errors.push(`invalid 'type' value: '${value}'`);
        continue;
      }
      if (prop.toLocaleLowerCase() === "pov") {
        if (!metadata.pov) {
          metadata.pov = value;
          continue;
        }
        metadata.errors.push(`duplicate 'pov' line: '${line}'`);
        continue;
      }
      const reserved = new Set(["info", "pov"]);
      if (normalizedProp && reserved.has(normalizedProp)) {
        metadata.errors.push(
          `invalid alias '${normalizedProp}' (value: '${value}')`,
        );
        continue;
      }
      // detect optional color
      const splitIndex = value.indexOf(":");
      const color =
        splitIndex > 0 ? value.substring(0, splitIndex).trim() : undefined;
      const who =
        splitIndex >= 0 ? value.substring(splitIndex + 1).trim() : value;
      metadata.alias[prop] = { raw: who, type: "who", tokens: [], color };
    }
    if (!metadata.type) {
      // default value (we don't set this at the beginning, so that we can detect faulty metadata)
      metadata.type = "all";
    }
    if (!metadata.pov) {
      metadata.errors.push("warning: no pov set");
    }
    const token: ChatMeta = {
      type: "chatMeta",
      raw: tokens.map((t) => t.raw).join(""),
      povTokens: [],
      typeTokens: [],
      metadata: metadata,
    };
    // Special case for missing pov "who"
    const pov = Object.entries(metadata.alias).find(
      ([alias, who]) => alias === metadata.pov || who.raw === metadata.pov,
    );
    if (!pov) {
      metadata.alias[metadata.pov] = {
        raw: metadata.pov,
        type: "who",
        tokens: [],
      };
    } else {
      metadata.pov = pov[0];
    }
    // Set "isPov" correctly
    metadata.alias[metadata.pov]!.isPov = true;

    // Special case for "info" who
    metadata.alias["info"] = { raw: "info", type: "who", tokens: [] };
    for (const token of Object.values(metadata.alias)) {
      lexer.inline(token.raw, token.tokens);
    }
    if (metadata.pov) {
      lexer.inline(metadata.pov, token.povTokens);
    } else {
      lexer.inline("`none`", token.povTokens);
    }
    lexer.inline(`\`${metadata.type}\``, token.typeTokens);
    return token;
  },
  renderer: (token, parser) => {
    const row = (prop: string, value: Token[] | undefined) =>
      `  <tr><td>${prop}</td><td>${value ? parser.parseInline(value) : "`none`"}</td></tr>`;
    let table = `<table class="debug" style="border:2px solid black;"><thead><tr><th scope="col">Property</th><th scope="col">Value</th></tr></thead><tbody>\n`;
    table += row("type", token.typeTokens);
    table += row("pov", token.povTokens);
    const metadata = token.metadata as Metadata;
    table += Object.entries(metadata.alias)
      .map(([alias, token]) => row(alias, token.tokens))
      .join("");
    table += `</tbody></table>`;

    if (metadata.errors.length === 0) {
      return table;
    }

    const errors = `<p class="warning">:stop_sign: Metadata errors:</p>\n<ol class="warning">\n  <li>${metadata.errors.join(
      "</li>\n  <li>",
    )}</li>\n</ol>`;

    return `${errors}${table}`;
  },
};

// FIXME: be smarter about this?
function toCssClass(text: string) {
  const norm = text.replaceAll(/[^a-zA-Z0-9_]/, "-");
  return `char-${norm}`;
}

interface Chat extends TypedToken<"chat"> {
  metadata: Metadata;
  tokens: Token[];
  header: Tokens.Heading;
}

interface Message extends TypedToken<"message"> {
  who?: Who;
  rawWho: string;
  replyId?: string;
  reply?: Message;
  rawMessage: string;
  tokens: Token[];
  asReply?: boolean;
}

const chat: MarkedExtension<"chat", Chat> = {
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
      depth: headerMatch[1]?.length ?? 0,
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
      if (l.trim().match(/^---+$/) || l.trim().match(/^===+$/)) {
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
      const message: Message = {
        type: "message",
        rawWho: who,
        replyId,
        rawMessage: messageText,
        raw: whoPlus + messageText,
        tokens: [],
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
    // console.error(JSON.stringify(messagesById, null, 2));
    if (messages.length === 0) {
      // No senders, so none skipped
      return chat;
    }
    // Fill in skipped senders
    let alias: string | undefined = undefined;
    for (const message of messages) {
      alias = message.rawWho || alias || "_**MISSING SENDER**_";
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
    // FIXME: allow different heading depths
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

export const chatExtensions: TokenizerAndRendererExtension[] = [
  message,
  who,
  convertExtension(react),
  // we only want to detect chatMeta in certain circumstances
  { name: chatMeta.type, renderer: convertExtension(chatMeta).renderer },
  convertExtension(chat),
];

// Most straightforward way to detect a chat:
// - it has full metadata
// - it's wrapped in [chat] [/chat]
