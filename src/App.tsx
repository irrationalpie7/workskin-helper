import DOMPurify from "dompurify";
import { Instructions } from "./site/Instructions";
import { asRawMd } from "./site/miniParser";
import exampleMd from "./assets/example.md?raw";
import { parse } from "./marked/parser";
import "./style.css";
import supercilousImg from "./assets/supercilious-wide.jpg";
import { Editor } from "./site/Editor";

const plain = DOMPurify.sanitize(asRawMd(exampleMd));
const fancy = DOMPurify.sanitize(await parse(exampleMd));

export function App() {
  return (
    <>
      <img src={supercilousImg} width="170" alt="A supercilious cat" />
      <h1>Workskin helper</h1>
      <Instructions />
      <Editor />
      <section>
        <h2>Example text chat, as markdown</h2>
        <div
          className="raw-markdown"
          dangerouslySetInnerHTML={{ __html: plain }}
        />
      </section>
      <section id="workskin">
        <h2>Same example, as formatted html</h2>
        <div dangerouslySetInnerHTML={{ __html: fancy }} />
      </section>
    </>
  );
}
