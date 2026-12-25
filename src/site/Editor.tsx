import { languages } from '@codemirror/language-data';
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
  Separator,
} from '@mdxeditor/editor';
import { headingsPlugin } from '@mdxeditor/editor';

import '@mdxeditor/editor/style.css';
import { useEffect, useRef, useState } from 'react';

import exampleMd from '../assets/example.md?raw';
import { PreviewButton } from './PreviewButton';

export function Editor({
  formatPreview,
}: {
  formatPreview: (markdown: string) => void;
}) {
  const ref = useRef<MDXEditorMethods>(null);

  // Sync editor color scheme to prefers-color-scheme
  const [schemeClassName, setSchemeClassName] = useState<string>(
    window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark-theme'
      : '',
  );
  useEffect(() => {
    const handleSchemeChange = (e: MediaQueryListEvent) => {
      setSchemeClassName(e.matches ? 'dark-theme' : '');
    };
    window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', handleSchemeChange);
    return () => {
      window
        .matchMedia('(prefers-color-scheme: dark)')
        .removeEventListener('change', handleSchemeChange);
    };
  });

  return (
    <MDXEditor
      ref={ref}
      markdown={exampleMd}
      toMarkdownOptions={{ rule: '-' }}
      className={schemeClassName}
      plugins={[
        toolbarPlugin({
          toolbarClassName: 'my-classname',
          toolbarContents: () => (
            <>
              <PreviewButton
                getMarkdown={ref.current?.getMarkdown}
                formatPreview={formatPreview}
              />
              <DiffSourceToggleWrapper>
                <UndoRedo />
                <Separator />
                <BoldItalicUnderlineToggles />
                <Separator />
                <StrikeThroughSupSubToggles />
                <Separator />
                <ListsToggle />
                <Separator />
                <BlockTypeSelect />
                <Separator />
                <CreateLink />
                <InsertImage />
                <InsertThematicBreak />
                <Separator />
                <InsertTable />
                <InsertCodeBlock />
              </DiffSourceToggleWrapper>
            </>
          ),
        }),
        headingsPlugin(),
        quotePlugin(),
        listsPlugin(),
        thematicBreakPlugin(),
        linkPlugin(),
        linkDialogPlugin(),
        tablePlugin(),
        codeBlockPlugin({
          codeBlockEditorDescriptors: [
            {
              priority: -10,
              match: () => true,
              Editor: CodeMirrorEditor,
            },
          ],
        }),
        // TODO: possibly the chat metadata block could be interpreted as code block in a particular custom language?
        codeMirrorPlugin({ codeBlockLanguages: languages }),
        imagePlugin(),
        // TODO: add some way to set the previous version to compare to
        // https://mdxeditor.dev/editor/docs/diff-source#programmatic-edits-and-mode-switches
        diffSourcePlugin(),
        markdownShortcutPlugin(),
      ]}
    />
  );
}
