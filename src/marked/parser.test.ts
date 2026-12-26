import { expect, test, describe } from 'vitest';

import { parse } from './parser';

// TODO: For each kind of test, verify that both block and inline
// formatting are detected within it (as is relevant per each)

/**
 * Extract a matching substring by specifing a start and end string to
 * match. This gives a better error message than comparing to a regex
 * would.
 *
 * @param text The text to look for a match in
 * @param start The start text to match (inclusive)
 * @param end The end text to match (inclusive)
 * @param position Optional minimum index for `start`
 * @returns The first occurrence of `start ... end` in `text`
 */
function extractMatch({
  text,
  start,
  end,
  position = 0,
}: {
  text: string;
  start: string;
  end: string;
  position?: number;
}): string {
  const startIndex = text.indexOf(start, position);
  if (startIndex < 0) {
    throw new Error(
      `unable to find ${start} after i=${position} in:\n'${text}'`,
    );
  }
  const endIndex = text.indexOf(end, startIndex + 1);
  if (endIndex < 0) {
    throw new Error(
      `unable to find ${end} after i=${startIndex + 1} in:\n'${text}'`,
    );
  }
  return text.substring(startIndex, endIndex + end.length);
}

describe(parse, () => {
  test('a simple string becomes a paragraph', async () => {
    expect(await parse('hi')).toBe('<p>hi</p>\n');
  });

  test('an :emoji: becomes the emoji', async () => {
    expect(await parse(':heart:')).toBe('<p>❤️</p>\n');
  });

  test("a 'screenshot' becomes a figure", async () => {
    expect(
      await parse('[screenshot]once upon a time[/screenshot]'),
    ).toBe(
      [
        '<figure class="screenshot">',
        '  <figcaption><b>Screenshot:</b></figcaption>',
        '  <blockquote>',
        '<p>once upon a time</p>',
        '  </blockquote>',
        '</figure>',
        '',
      ].join('\n'),
    );
  });

  test('a markdown image becomes an image', async () => {
    expect(
      await parse(
        '![description alt text](linky/linky/link "title text")',
      ),
    ).toBe(
      '<p><img src="linky/linky/link" alt="description alt text" title="title text"></p>\n',
    );
  });

  describe('chat parser', () => {
    describe('a basic chat', () => {
      const rawChat =
        '# chat heading\n' +
        // metadata
        'meta:\npov:a\na:Alice\nb:Bob\n\n' +
        // messages
        'a: says hi\n\n' +
        'b: also says hi';

      test('detects the chat', async () => {
        const chat = await parse(rawChat);

        // Computing the substring gives a better failure message
        const chatStart = chat.substring(0, chat.indexOf('>') + 1);
        // chat with header defaulting to h3
        expect(chatStart).toBe('<div class="phone">');

        // final </div>
        const chatEnd = chat.substring(chat.lastIndexOf('<'));
        expect(chatEnd).toBe('</div>\n');
      });

      test('formats the header', async () => {
        const chat = await parse(rawChat);

        // chat header, defaulting to h3
        const header = extractMatch({
          text: chat,
          start: '<h3',
          end: '</h3>',
        });
        expect(header).toBe(
          '<h3 class="phoneheader"><span class="hiddeninfo">Chat with: </span>chat heading</h3>',
        );
      });

      test('formats a pov message', async () => {
        const chat = await parse(rawChat);

        // chat message, from pov character
        const message = extractMatch({
          text: chat,
          start: '<div class="pov new-sender">',
          end: '</div>',
        });
        // chat message: **Alice** <br> says hi
        expect(message).toBe(
          '<div class="pov new-sender"><p><strong class=" who">Alice</strong><br class="decorative"/><span class="text"> says hi</span></p>\n</div>',
        );
      });

      test('formats a non-pov message', async () => {
        const chat = await parse(rawChat);

        // chat message, from non-pov character
        const message = extractMatch({
          text: chat,
          start: '<div class="non-pov new-sender">',
          end: '</div>',
        });
        // chat message: **Bob** <br> also says hi
        expect(message).toBe(
          '<div class="non-pov new-sender"><p><strong class=" who">Bob</strong><br class="decorative"/><span class="text"> also says hi</span></p>\n</div>',
        );
      });
    });

    describe('understands chat metadata', async () => {
      const extractMetadatas = (text: string) => {
        const start = '<div class="debug">';
        const matches: string[] = [];

        while (text.includes(start)) {
          const match = extractMatch({
            text,
            start: '<div class="debug">',
            end: '</div>',
          });
          matches.push(match);
          text = text.substring(text.indexOf(match) + match.length);
        }

        return matches.map((match) => {
          const metadata = {
            metadata: extractMatch({
              text: match,
              start: '<p>',
              end: '</p>',
            }),
            errors: '',
          };
          if (match.includes('<li>')) {
            metadata.errors = extractMatch({
              text: match,
              start: '<ul>',
              end: '</ul>',
            });
          }
          return metadata;
        });
      };

      const extractMetadata = (text: string) =>
        extractMetadatas(text)[0] ?? { metadata: '', errors: '' };

      test('basic metadata', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\npov:a\na:Alice\nb:Bob\n\n' +
          // messages
          'a: says hi\n\n' +
          'b: also says hi';
        const chat = await parse(rawChat);
        const { metadata, errors } = extractMetadata(chat);
        expect(metadata).toEqual(
          [
            // metadata pieces
            '<p>meta:',
            'pov: a',
            'a: Alice',
            'b: Bob</p>',
          ].join('<br>'),
        );
        expect(errors).toEqual('');
      });

      test('bad chat type', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\ntype:bad\na:Alice\npov:a\n\n' +
          // messages
          'a: says hi';
        const chat = await parse(rawChat);
        const { errors } = extractMetadata(chat);
        expect(errors).toContain(
          "type 'bad' is invalid (should be one of all/group/private)",
        );
      });

      test('no pov set', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\na:Alice\n\n' +
          // messages
          'a: says hi';
        const chat = await parse(rawChat);
        const { errors } = extractMetadata(chat);
        expect(errors).toContain(
          'warning: no pov (point-of-view character) set',
        );
      });

      test('unrecognized alias', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\npov:a\na:Alice\n\n' +
          // messages
          'b: says hi';
        const chat = await parse(rawChat);
        const { errors } = extractMetadata(chat);
        expect(errors).toContain('unrecognized alias(es): [b]');
      });

      test('insufficient spacing after metadata', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\npov:a\na:Alice\n' +
          // messages
          'a: says hi';
        const chat = await parse(rawChat);
        const { errors } = extractMetadata(chat);
        expect(errors).toContain(
          "duplicate property a, excluded line 'a: says hi'",
        );
        // verify that 'a: says hi' got detected as a text message
        // chat message, from pov character
        const message = extractMatch({
          text: chat,
          start: '<div class="pov new-sender">',
          end: '</div>',
        });
        // chat message: **Alice** <br> says hi
        expect(message).toBe(
          '<div class="pov new-sender"><p><strong class=" who">Alice</strong><br class="decorative"/><span class="text"> says hi</span></p>\n</div>',
        );
      });

      test('multiple chats', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\npov:a\na:Alice\nb:Bob\n\n' +
          // messages
          'a: says hi\n\n' +
          'b: also says hi\n\n' +
          '---\n\n' +
          // second chat
          '# chat heading\n' +
          // metadata
          // 'meta:\npov:a\na:Alice\nb:Bob\n\n' +
          // messages
          'a: says hi\n\n' +
          'b: also says hi\n\n';
        const chat = await parse(rawChat);
        const metadatas = extractMetadatas(chat);
        const expectedMetadata = [
          // metadata pieces
          '<p>meta:',
          'pov: a',
          'a: Alice',
          'b: Bob</p>',
        ].join('<br>');
        expect(metadatas.map(({ metadata }) => metadata)).toEqual([
          expectedMetadata,
          expectedMetadata,
        ]);
        expect(metadatas.map(({ errors }) => errors)).toEqual([
          '',
          // Second chat knows it's a copy
          "<ul><li>Copied from '# chat heading' metadata</li></ul>",
        ]);
      });

      test('merge with pov swap', async () => {
        const rawChat =
          '# chat heading\n' +
          // metadata
          'meta:\npov:a\na:Alice\nb:Bob\n\n' +
          // messages
          'a: says hi\n\n' +
          'b: also says hi\n\n' +
          '---\n\n' +
          // second chat
          '# chat heading\n' +
          // metadata
          'meta:\npov:b\nmerge:true\n\n' +
          // messages
          'a: says hi\n\n' +
          'b: also says hi\n\n';
        const chat = await parse(rawChat);
        const metadatas = extractMetadatas(chat);
        expect(metadatas.map(({ metadata }) => metadata)).toEqual([
          [
            // metadata pieces
            '<p>meta:',
            'pov: a',
            'a: Alice',
            'b: Bob</p>',
          ].join('<br>'),
          [
            // metadata pieces
            '<p>meta:',
            'pov: b',
            'merge: true</p>',
          ].join('<br>'),
        ]);
        expect(metadatas.map(({ errors }) => errors)).toEqual([
          '',
          // Second chat knows it's a copy
          "<ul><li>Merged with config for chat '# chat heading'</li></ul>",
        ]);
      });
    });

    test('supports sending image without text', async () => {
      const rawChat =
        '# chat *heading*\n' +
        // metadata
        'meta:\npov:a\na:Alice\n\n' +
        // image message
        'a: ![description alt text](linky/linky/link "title text")\n\n' +
        'a: hi\n\n';
      const chat = await parse(rawChat);

      // chat message, from pov character
      const message = extractMatch({
        text: chat,
        start: '<div class="pov new-sender">',
        end: '</div>',
      });
      // chat message: **Alice** <br> says hi
      expect(message).toBe(
        // FIXME: add width
        '<div class="pov new-sender"><p><strong class=" who">Alice</strong><br class="decorative" /> <img src="linky/linky/link" alt="description alt text" title="title text"></p></div>',
      );
      // <p><img src="linky/linky/link" alt="description alt text" title="title text"></p>
    });

    test('formats a header with inline formatting', async () => {
      const rawChat =
        '# chat *heading*\n' +
        // metadata
        'meta:\npov:a\na:Alice\n\n' +
        // messages
        'a: says hi\n\n';
      const chat = await parse(rawChat);

      // chat header, defaulting to h3
      const header = extractMatch({
        text: chat,
        start: '<h3',
        end: '</h3>',
      });
      expect(header).toBe(
        '<h3 class="phoneheader"><span class="hiddeninfo">Chat with: </span>chat ' +
          // This:
          '<em>heading</em></h3>',
      );
    });

    test('formats a message with inline formatting', async () => {
      const rawChat =
        '# chat heading\n' +
        // metadata
        'meta:\npov:a\na:Alice\n\n' +
        // messages
        'a: says *hi*\n\n';
      const chat = await parse(rawChat);

      // chat message, from pov character
      const message = extractMatch({
        text: chat,
        start: '<div class="pov new-sender">',
        end: '</div>',
      });
      // chat message: **Alice** <br> says hi
      expect(message).toBe(
        '<div class="pov new-sender"><p><strong class=" who">Alice</strong><br class="decorative"/><span class="text"> says ' +
          // This:
          '<em>hi</em>' +
          '</span></p>\n</div>',
      );
    });

    test('formats a display name with inline formatting', async () => {
      const rawChat =
        '# chat heading\n' +
        // metadata
        'meta:\npov:a\na:*Alice*\n\n' +
        // messages
        'a: says hi\n\n';
      const chat = await parse(rawChat);

      // chat message, from pov character
      const message = extractMatch({
        text: chat,
        start: '<div class="pov new-sender">',
        end: '</div>',
      });
      // chat message: **Alice** <br> says hi
      expect(message).toBe(
        '<div class="pov new-sender"><p><strong class=" who">' +
          // This:
          '<em>Alice</em>' +
          '</strong><br class="decorative"/><span class="text"> says hi</span></p>\n</div>',
      );
    });

    test.only('formats a double-text message with new-sender', async () => {
      const rawChat =
        '# chat heading\n' +
        // metadata
        'meta:\npov:a\na:Alice\nb:Bob\n\n' +
        // messages
        'a: says 1\n\n' +
        // messages
        'says 2\n\n' +
        // messages
        'a: says 3\n\n' +
        // messages
        'b:says 4\n\n';
      const chat = await parse(rawChat);

      // chat messages, from pov or non-pov character
      const messageClasses = Array.from(
        chat.matchAll(/<div class="(non-)?pov[^>]*>/g),
      ).map((m) => m[0]);
      expect(messageClasses).toEqual([
        '<div class="pov new-sender">',
        '<div class="pov">',
        '<div class="pov">',
        '<div class="non-pov new-sender">',
      ]);
      const messageText = Array.from(
        chat.matchAll(/<[a-z]+ class="text">[^>]*>/g),
      ).map((m) => m[0]);
      expect(messageText).toEqual([
        '<span class="text"> says 1</span>',
        '<span class="text">says 2</span>',
        '<span class="text"> says 3</span>',
        '<span class="text">says 4</span>',
      ]);
    });
  });
});
