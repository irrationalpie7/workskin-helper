import "./style.css";
import supercilousImg from "./assets/supercilious-wide.jpg";
import exampleMd from "./assets/example.md?raw";
import DOMPurify from "dompurify";
import { parse } from "./marked/marked.ts";

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
<section id="center">
  <div class="hero">
    <img src="${supercilousImg}" width="170" alt="A supercilious cat"/>
  </div>
  <div>
    <h1>Workskin helper</h1>
    <p>Hello world!</p>
    <pre>${DOMPurify.sanitize(exampleMd)}</pre>
  </div>
</section>

<div class="ticks"></div>
<section id="spacer"></section>

<section id="workskin">${DOMPurify.sanitize(await parse(exampleMd))}</section>
`;
