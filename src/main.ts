import "./style.css";
import supercilousImg from "./assets/supercilious-wide.jpg";
import exampleMd from "./assets/example.md?raw";
import DOMPurify from "dompurify";
import { parse } from "./marked/parser.ts";
import instuctionsMd from "./assets/instructions.md?raw";

function asRawMd(raw: string): string {
  const lines = raw.split("\n").map((l) => {
    if (l.trim() == "") {
      return "";
    }
    const spaces = l.match(/^\s+/);
    if (!spaces) {
      return l;
    }
    return `${spaces[0]
      .replaceAll(/\t/g, "&nbsp;&nbsp;")
      .replaceAll(/\s/g, "&nbsp;")}${l.trim()}`;
  });
  const text = lines
    .join("\n")
    .trim()
    .replaceAll(/\n\n+/g, "</p><p>")
    .replaceAll(/\n/g, "<br/>");
  return `<p>${text}</p>`;
}

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
<img src="${supercilousImg}" width="170" alt="A supercilious cat"/>
<h1>Workskin helper</h1>

<section>
  <h2>Input for the auto-formatter</h2>
  <p>
    The core of this formatting language is based around <a href="https://www.markdownguide.org/getting-started/">markdown</a>, a formatting language designed to be relatively unobtrusive. You may have seen some of it before---for example, discord formatting is also markdown-inspired. Some parts are marked <strong>[Future]</strong> if they don't work yet.
  </p>
  <details>
    <summary>Expand for more info on the formatting language</summary>
    ${DOMPurify.sanitize(await parse(instuctionsMd))}
  </details>
</section>

<section>
  <h2>Example text chat, as markdown</h2>
  <div class="raw-markdown">
    ${DOMPurify.sanitize(asRawMd(exampleMd))}
  </div>
</section>

<section id="workskin">
  <h2>Same example, as formatted html</h2>
  ${DOMPurify.sanitize(await parse(exampleMd))}
</section>
`;
