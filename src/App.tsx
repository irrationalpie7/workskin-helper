import DOMPurify from "dompurify";
import { Instructions } from "./site/Instructions";
import exampleMd from "./assets/example.md?raw";
import { parse } from "./marked/parser";
import "./style.css";
import supercilousImg from "./assets/supercilious-wide.jpg";
import { Editor } from "./site/Editor";
import { ExportButton } from "./site/ExportButton";
import { useEffect, useState } from "react";

export function App() {
  const [markdown, setMarkdown] = useState<string>(exampleMd);
  const [fancy, setFancy] = useState<string>("");

  useEffect(() => {
    parse(markdown).then((md) => setFancy(DOMPurify.sanitize(md)));
  }, [markdown]);

  return (
    <>
      <img src={supercilousImg} width="170" alt="A supercilious cat" />
      <h1>Workskin helper</h1>
      <Instructions />
      <Editor
        formatPreview={(markdown: string) => {
          setMarkdown(markdown);
        }}
      />
      <section id="workskin">
        <h2 id="formatted-header">As formatted html</h2>
        <ExportButton html={fancy} />
        <div dangerouslySetInnerHTML={{ __html: fancy }} />
      </section>
    </>
  );
}
