import { Marked } from 'marked';
import { markedEmoji } from 'marked-emoji';

import { markedExtensions, markedOptions } from './config';
import { emojiOptions } from './emoji';
import { markedSmartypantsLite } from './smarty';

/* see https://marked.js.org/using_pro#extensions */
let parser: Marked<string, string> | undefined;

function setUpParser(): Marked<string, string> {
  if (parser) {
    return parser;
  }
  const marker = new Marked(markedOptions);

  marker.use(markedEmoji(emojiOptions));
  marker.use(...markedExtensions);
  marker.use(markedSmartypantsLite());

  parser = marker;
  return marker;
}

export async function parse(text: string): Promise<string> {
  const p = setUpParser().parse(text);
  if (typeof p === 'string') {
    return p;
  }
  return p;
}
