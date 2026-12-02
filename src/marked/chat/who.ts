import type { RendererExtension } from "marked";
import type { TypedToken } from "../helpers";

export interface Who extends Required<TypedToken<"who">> {
  color?: string;
  display?: string;
  inner?: boolean;
  isPov?: boolean;
}

export const who: RendererExtension = {
  name: "who",
  renderer(token) {
    return `<strong class="${token.inner ? "inner " : ""} who">${this.parser.parseInline(token.tokens ?? [])}</strong>`;
  },
};
