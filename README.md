# Workskin Helper

Update in process: add deploy workflow + vite to bundle typescript. Refer
to workspaces/vite-test/workskin-helper for original template

I figure we can replace the "read from file" bs with two dist pages: one to do the thing, one that's just the static example page

Do `npm run build` to build the `/dist` folder. Hopefully this will handle
mapping and/or bundling dependencies?

To run: `npm run dev` and go to [http://localhost:5173/workskin-helper/](http://localhost:5173/workskin-helper/)

To test: `npm test`

Setup thoughts per workskin:

- transformation rules
- css
- css tweaks (e.g. per character)

Setup thoughts for the page:

- Stretch: linked html vs rich text editor, with ability to "clean" html if e.g. pasting from gdocs or "html-ify" markdown
- Apply formatting to selection
- Preview with or without style applied
- Preview in light or dark mode

// Lexer: markdown --> tokens
// Parser: tokens --> render (html)

## Code architecture

- Toast handles outer markdown parsing. It has a notion of custom blocks (`$$customBlock\nblock stuff\n$$`), for which we delegate to marked.

## Phone

Example desired outputs:

So essentially, as you parse:

- See a new "character block"
  - Close all outstanding blocks
- Start a new paragraph
  - Add character child
  - Peek next line:
    - If it starts with spaces plus a "complex" char and another space (`/\s*[-*>] `), close paragraph
    - If it starts with a new character block, go back to the top.

---

- `<div>`
  - `<p>`
    - `<span>`Character:`</span>`
    - `<span>`Simple text`</span>`
  - `</p>`
- `</div>`
- `<div>`
  - `<p>`
    - `<span>`Character:`</span>`
    - `<span>`Text`</span>`
    - `<span>`Double text`</span>`
  - `</p>`
- `</div>`
- `<div>`
  - `<p>`
    - `<span>`Character:`</span>`
  - `</p>`
  - `<div>`
    - `<p>`Multi-part/multi-formatted text:`</p>`
    - `<ul><li>`It even has a list`</li><li>`Or possibly a blockquote`</li></ul>`
  - `</div>`
- `</div>`
- `<div>`
  - `<p>`
    - `<span>`Character:`</span>`
    - `<span>`Text`</span>`
    - `<span>`Simple double text`</span>`
  - `</p>`
  - `<div>`
    - `<p>`Complex double-text`</p>`
    - `<ul><li>`It even has a list`</li><li>`Or possibly a blockquote`</li></ul>`
  - `</div>`
- `</div>`
