import type {
  Token,
  Tokens,
  RendererExtension,
  TokenizerAndRendererExtension,
  Lexer,
} from "marked";
import {
  capturePara,
  captureBlock,
  captureSpace,
  convertExtension,
  possibleTag,
  type MarkedExtension,
  type TypedToken,
} from "./customBlockHelpers";

const who: RendererExtension = {
  name: "who",
  renderer(token) {
    let br = "<br />";
    if (token.solo) {
      br = "";
    }
    return `<b class="${token.solo}">${this.parser.parseInline(token.tokens ?? [])}:</b>${br}`;
  },
};

const message: RendererExtension = {
  name: "message",
  renderer(token) {
    if (token.type !== "message") {
      throw new Error("what the hell?");
    }
    const message = token as Message;
    const className =
      message.rawWho.toLocaleLowerCase() === "info" ? "info" : "message";
    const para = message.tokens.find((p) => p.raw.trim());
    if (para && para.type === "paragraph") {
      para.tokens ||= [];
      para.tokens.unshift(message.who!);
    } else {
      message.who!.solo = true;
      message.tokens.unshift({
        type: "paragraph",
        raw: message.rawWho,
        tokens: [message.who!],
      });
    }
    return `<div class="${className}">${this.parser.parse(message.tokens)}\n</div>\n`;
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
      text: inner.trim(),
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
  alias: Record<string, Required<TypedToken<"who">>>;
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
): Required<TypedToken<"who">> | undefined {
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
  const token: Required<TypedToken<"who">> = {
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
    src = capturePara(src, tokens);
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
        if (metadata.type && metadata.type !== value.toLocaleLowerCase()) {
          metadata.errors.push(`duplicate 'type' value: '${value}'`);
          continue;
        }
        if (validType.has(value.toLocaleLowerCase())) {
          metadata.type = value.toLocaleLowerCase() as Metadata["type"];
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
      metadata.alias[prop] = { raw: value, type: "who", tokens: [] };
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
    // Special case for 'info' "who"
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
}

interface Message extends TypedToken<"message"> {
  who?: Required<TypedToken<"who">>;
  rawWho: string;
  rawMessage: string;
  tokens: Token[];
}

const chat: MarkedExtension<"chat", Chat> = {
  type: "chat",
  level: "block",
  // header followed by metadata block:
  start: (src) => src.match(/#+ .+?\n(\s*\n)*(meta|pov):/gi)?.index,
  tokenizer: (src, lexer) => {
    const chat: Chat = {
      type: "chat",
      raw: src,
      tokens: [],
      // We'll set the metadata and messages later
      metadata: undefined as unknown as Metadata,
      messages: undefined as unknown as Message[],
    };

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
    chat.tokens.push(header);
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

    // Detect the chat's messages (info lines are treated as messages sent by "info" for now)
    while (src.trim()) {
      src = captureSpace(src, chat.tokens);
      const l = capturePara(src, chat.tokens);
      const whoPlus = l.match(/^.*?:\s*/)?.[0] ?? "";
      const who = whoPlus.split(":", 1)[0]!.trim();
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
      const message: Message = {
        type: "message",
        rawWho: who,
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
    if (messages.length === 0) {
      return chat;
    }
    // Fill in skipped senders
    let alias = undefined;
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
    // skip messages with only "who" info
    chat.tokens
      .filter((t) => t.type === "message" && !t.rawMessage.trim())
      .forEach((t) => (t.type = "skip"));
    chat.raw = chat.tokens.map((t) => t.raw).join("");
    return chat;
  },
  renderer: (token, parser) => {
    return `<div class="chat">${parser.parse(token.tokens)}\n</div>\n`;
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
