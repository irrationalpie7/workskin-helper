import {
  MDXEditor,
  type MDXEditorMethods,
  UndoRedo,
  BoldItalicUnderlineToggles,
  toolbarPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  codeBlockPlugin,
  InsertCodeBlock,
  InsertTable,
  searchPlugin,
  tablePlugin,
  thematicBreakPlugin,
  codeMirrorPlugin,
  CodeMirrorEditor,
  DiffSourceToggleWrapper,
  StrikeThroughSupSubToggles,
  ListsToggle,
  BlockTypeSelect,
  CreateLink,
  InsertImage,
  InsertThematicBreak,
  diffSourcePlugin,
  imagePlugin,
  linkDialogPlugin,
} from "@mdxeditor/editor";
import { headingsPlugin } from "@mdxeditor/editor";
import { languages } from "@codemirror/language-data";

import "@mdxeditor/editor/style.css";
import { useRef } from "react";

export function Editor() {
  const ref = useRef<MDXEditorMethods>(null);
  return (
    <MDXEditor
      ref={ref}
      markdown="# Hello world\n\nYay hi"
      plugins={[
        toolbarPlugin({
          toolbarClassName: "my-classname",
          toolbarContents: () => (
            <DiffSourceToggleWrapper>
              <UndoRedo />
              <BoldItalicUnderlineToggles />
              <StrikeThroughSupSubToggles />
              <ListsToggle />
              <BlockTypeSelect />
              <CreateLink />
              <InsertImage />
              <InsertThematicBreak />
              <InsertCodeBlock />
              <InsertTable />
            </DiffSourceToggleWrapper>
          ),
        }),
        markdownShortcutPlugin(),
        headingsPlugin(),
        quotePlugin(),
        listsPlugin(),
        thematicBreakPlugin(),
        linkPlugin(),
        linkDialogPlugin(),
        tablePlugin(),
        codeBlockPlugin({
          codeBlockEditorDescriptors: [
            { priority: -10, match: (_) => true, Editor: CodeMirrorEditor },
          ],
        }),
        // TODO: possibly the metadata block could be interpreted as code block in a particular custom language?
        codeMirrorPlugin({ codeBlockLanguages: languages }),
        searchPlugin(),
        imagePlugin(),
        // TODO: add some way to set the previous version to compare to
        // https://mdxeditor.dev/editor/docs/diff-source#programmatic-edits-and-mode-switches
        diffSourcePlugin(),
      ]}
    />
  );
}
