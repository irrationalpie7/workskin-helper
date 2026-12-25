import { useState } from 'react';

import exampleMd from './assets/example.md?raw';
import supercilousImg from './assets/supercilious-wide.jpg';

import './style.css';
import { Editor } from './site/Editor';
import { Instructions } from './site/Instructions';
import { useSanitized } from './site/useSanitized';
import { Workskin } from './site/Workskin';

export function App() {
  const [markdown, setMarkdown] = useState<string>(exampleMd);
  const sanitized = useSanitized(markdown);

  return (
    <>
      <img
        src={supercilousImg}
        width="170"
        alt="A supercilious cat"
      />
      <h1>Workskin helper</h1>
      <Instructions />
      <Editor
        formatPreview={(markdown: string) => {
          setMarkdown(markdown);
        }}
      />
      <Workskin html={sanitized} />
    </>
  );
}
