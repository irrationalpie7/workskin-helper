import type { Lexer, Token } from "marked";
import {
  captureSpace,
  peekPara,
  type TypedToken,
  type MarkedExtension,
} from "../helpers";
import type { Who } from "./who";

export interface Metadata {
  type: "all" | "group" | "private";
  pov: string;
  alias: Record<string, Who>;
  errors: string[];
}

export interface ChatMeta extends TypedToken<"chatMeta"> {
  metadata: Metadata;
  povTokens: Token[];
  typeTokens: Token[];
}

const metadataStart = /meta:|pov:|metadata:|type:/i;

// FIXME: be better about consuming spaces & etc
export const chatMeta: MarkedExtension<"chatMeta", ChatMeta> = {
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
      `    <tr><td>${prop}</td><td>${value ? parser.parseInline(value) : "`none`"}</td></tr>\n`;
    let table = `<table class="debug" style="border:2px solid black;">\n  <thead>\n    <tr><th scope="col">Property</th><th scope="col">Value</th></tr>\n  </thead>\n  <tbody>\n`;
    table += row("type", token.typeTokens);
    table += row("pov", token.povTokens);
    const metadata = token.metadata as Metadata;
    table += Object.entries(metadata.alias)
      .map(([alias, token]) => row(alias, token.tokens))
      .join("");
    table += `  </tbody>\n</table>\n`;

    if (metadata.errors.length === 0) {
      return table;
    }

    const errors = `<p class="warning">:stop_sign: Metadata errors:</p>\n<ol class="warning">\n  <li>${metadata.errors.join(
      "</li>\n  <li>",
    )}</li>\n</ol>`;

    return `${errors}${table}`;
  },
};
