import type { RendererExtension, Token } from "marked";
import { type Tag, type TypedToken, tagToken } from "../helpers";
import type { Who } from "./who";

/** A single message + its metadata */
export interface Message extends TypedToken<"message"> {
  /** Who sent the message */
  who?: Who;
  /** alias for sender (or "info") */
  rawWho: string;
  /** ID of this message */
  replyId?: string;
  /** The actual message we're replying to */
  reply?: Message;
  /** Whether this message should be rendered as a message, or as a quoted reply */
  asReply?: boolean;
  /** The raw message text (excluding sender & other metadata) */
  rawMessage: string;
  /** The tokens of the raw message */
  tokens: Token[];
}

export const message: RendererExtension = {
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
      message.reply = undefined;
      // prepend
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
    // "if the message starts with a paragraph, and doesn't have a reply in the way"
    const augmentWhoPara = para && para.type === "paragraph" && !message.reply;
    const whoPara = augmentWhoPara
      ? (() => {
          para.tokens = [
            ...whoTokens,
            { type: "raw", raw: '<br class="decorative"/>' },
            tagToken({
              tag: "span",
              class: "text",
              tokens: para.tokens,
            }),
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
      if (message.asReply && augmentWhoPara) {
        // because of augmentWhoPara, we know this is a Tag token
        const lastToken = whoPara.tokens![whoPara.tokens!.length - 1] as Tag;
        lastToken.tokens!.push(tagToken({ tag: "span", class: "triple-dots" }));
        // hiddeninfo
        message.tokens = [
          whoPara,
          tagToken({
            tag: "div",
            class: "hiddeninfo",
            tokens: message.tokens,
          }),
        ];
      } else {
        message.tokens = [
          whoPara,
          tagToken({
            tag: "div",
            class: "text",
            tokens: message.tokens,
          }),
        ];
      }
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
    const classList = [];
    if (message.asReply) {
      classList.push("reply");
      // If we use .pov/.non-pov, we apply extra rules we don't want
      classList.push(message.who.isPov ? "pov-color" : "non-pov-color");
    } else {
      classList.push(message.who.isPov ? "pov" : "non-pov");
    }
    if (message.who.color) {
      classList.push(message.who.color);
    }
    const x = `<${tagType} class="${classList.join(" ")}">${this.parser.parse(message.tokens)}</${tagType}>\n`;
    if (message.reply) {
      // console.error(JSON.stringify(message.reply, null, 2));
      // console.error(x);
    }
    return x;
  },
};
