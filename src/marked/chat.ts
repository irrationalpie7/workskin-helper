import type {
  Token,
  RendererExtension,
  TokenizerAndRendererExtension,
} from "marked";

export const message: RendererExtension = {
  name: "message",
  renderer(token) {
    return `<div class="message">${this.parser.parse(token.tokens ?? [])}\n</div>\n`;
  },
};

const spanless: RendererExtension = {
  name: "spanless",
  renderer(token) {
    return this.parser.parseInline(token.tokens ?? []);
  },
};

export const info: RendererExtension = {
  name: "info",
  renderer(token) {
    return `<div class="info">${this.parser.parse(token.tokens ?? [])}\n</div>\n`;
  },
};

export const react: TokenizerAndRendererExtension = {
  name: "react",
  level: "inline",
  start(src: string) {
    return src.match(/\[[^\]]+ react\]/i)?.index;
  },
  tokenizer(src: string) {
    const match = src.match(/^\[([^\]]+) react\]/i);
    const raw = match?.[0];
    const inner = match?.[1];
    if (!match || !raw || !inner) {
      return undefined;
    }
    const token: Token = {
      type: "react",
      raw,
      text: inner.trim(),
      tokens: [],
    };
    this.lexer.inline(inner.trim(), token.tokens);
    return token;
  },
  renderer(token) {
    return `<span class="react">${this.parser.parseInline(token.tokens ?? [])}</span>`;
  },
};

interface Metadata {
  type: "all" | "group" | "private";
  pov: string;
  alias: Record<string, TokenIsh>;
  errors: string[];
}

interface TokenIsh {
  type: string;
  raw: string;
  tokens: Token[];
}

const chatMeta: TokenizerAndRendererExtension = {
  name: "chatMeta",
  start(src: string) {
    return src.match(new RegExp(`meta:`, "i"))?.index;
  },
  tokenizer(src: string, tokens: Token[]) {
    const miniSrc = src.split("\n\n", 1)[0]!;
    const lines = miniSrc.split("\n");
    if (lines[0]?.trim() !== "meta:") {
      return undefined;
    }
    const regex = /(.+?):(.+)/;
    const metadata: Metadata = {
      type: "all",
      pov: "",
      alias: {},
      errors: [],
    };
    let raw = lines[0];
    for (const line of lines.slice(1)) {
      if (line.trim() === "") {
        break;
      }
      raw += `\n${line}`;
      const match = line.match(regex);
      const prop = match?.[1]?.trim();
      const value = match?.[2]?.trim();
      if (!prop || !value) {
        metadata.errors.push(line);
        continue;
      }
      const validType = new Set(["group", "all", "private"]);
      if (prop.toLocaleLowerCase() === "type") {
        if (validType.has(value.toLocaleLowerCase())) {
          metadata.type = value.toLocaleLowerCase() as Metadata["type"];
          continue;
        }
        metadata.errors.push(
          `invalid type value: '${value.toLocaleLowerCase()}'`,
        );
        continue;
      }
      if (prop.toLocaleLowerCase() === "pov") {
        metadata.pov = value;
        continue;
      }
      if (prop.toLocaleLowerCase() === "info") {
        metadata.errors.push(`invalid alias 'info' (value: '${value}')`);
        continue;
      }
      metadata.alias[prop] = { raw: value, type: "spanless", tokens: [] };
    }
    const token: Token = {
      type: "chatMeta",
      raw,
      povTokens: [],
      typeTokens: [],
      metadata: metadata,
    };
    for (const token of Object.values(metadata.alias)) {
      this.lexer.inline(token.raw, token.tokens);
    }
    if (metadata.pov) {
      this.lexer.inline(metadata.pov, token.povTokens);
    } else {
      this.lexer.inline("`none`", token.povTokens);
    }
    this.lexer.inline(`\`${metadata.type}\``, token.typeTokens);
    return token;
  },
  renderer(token) {
    const row = (prop: string, value: Token[] | undefined) =>
      `  <tr><td>${prop}</td><td>${value ? this.parser.parseInline(value) : "`none`"}</td></tr>`;
    let table = `<table class="debug"><thead><tr><th scope="col">Property</th><th scope="col">Value</th></tr></thead><tbody>\n`;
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

    const errors = `<p class="warning">:stop-sign: Metadata errors:</p>\n<ol class="warning">\n  <li>${metadata.errors.join(
      "</li>\n  <li>",
    )}</li>\n</ol>`;

    return `${errors}${table}`;
  },
};

// FIXME: be smarter about this?
function toCssClass(text: string) {
  const norm = text.replaceAll(/[^a-zA-Z0-9]/, "-");
  return `char-${norm}`;
}
