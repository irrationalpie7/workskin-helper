import type { MarkedExtension } from 'marked';

import { convertExtension } from '../helpers';
import { chat } from './chat';
import { message } from './message';
import { chatMeta, metadataHook } from './metadata';
import { react } from './reaction';
import { who } from './who';

export const chatExtension: MarkedExtension = {
  extensions: [
    message,
    who,
    convertExtension(react),
    chatMeta,
    convertExtension(chat),
  ],
  hooks: metadataHook,
};
