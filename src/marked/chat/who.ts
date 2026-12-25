import type { RendererExtension } from 'marked';

import type { TypedToken } from '../helpers';

export interface Who extends Required<TypedToken<'who'>> {
  readonly color?: string;
  readonly display: string;
  readonly inner?: boolean;
  readonly isPov: boolean;
}

export const who: RendererExtension = {
  name: 'who',
  renderer(token) {
    return `<strong class="${token.inner ? 'inner ' : ''} who">${this.parser.parseInline(token.tokens ?? [])}</strong>`;
  },
};
