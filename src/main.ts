import "./local.css";
import supercilousImg from "./assets/supercilious-wide.jpg";
import exampleMd from "./assets/example.md?raw";
import DOMPurify from "dompurify";
import { parse } from "./marked/marked.ts";

function asRawMd(raw: string): string {
  const lines = raw.split("\n").map((l) => {
    if (l.trim() == "") {
      return "";
    }
    const spaces = l.match(/^\s+/);
    if (!spaces) {
      return l;
    }
    return `<code>${spaces[0]}</code>${l.trim()}`;
  });
  const text = lines
    .join("\n")
    .trim()
    .replaceAll(/\n\n+/g, "</p><p>")
    .replaceAll(/\n/g, "<br/>");
  return `<p>${text}</p>`;
}

console.log(asRawMd(exampleMd));

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
<section id="center">
  <div class="hero">
    <img src="${supercilousImg}" width="170" alt="A supercilious cat"/>
  </div>
  <div>
    <h1>Workskin helper</h1>
    <div class="raw-markdown">${DOMPurify.sanitize(asRawMd(exampleMd))}</div>
  </div>
</section>

<div class="ticks"></div>
<section id="spacer"></section>

<section id="workskin">${DOMPurify.sanitize(await parse(exampleMd))}</section>
`;
