import type { TokenizerAndRendererExtension } from "marked";
import { convertExtension } from "../helpers";
import { message } from "./message";
import { chatMeta } from "./metadata";
import { who } from "./who";
import { react } from "./reaction";
import { chat } from "./chat";

export const chatExtensions: TokenizerAndRendererExtension[] = [
  message,
  who,
  convertExtension(react),
  // we only want to detect chatMeta in certain circumstances
  { name: chatMeta.type, renderer: convertExtension(chatMeta).renderer },
  convertExtension(chat),
];
