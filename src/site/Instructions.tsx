import DOMPurify from "dompurify";
import instuctionsMd from "../assets/instructions.md?raw";
import { parse } from "marked";
import { useMemo } from "react";

const parsed = await parse(instuctionsMd);

export function Instructions(): React.JSX.Element {
  const sanitized = useMemo(() => DOMPurify.sanitize(parsed), [parsed]);
  return (
    <section>
      <h2>Input for the auto-formatter</h2>
      <p>
        The core of this formatting language is based around{" "}
        <a href="https://www.markdownguide.org/getting-started/">markdown</a>, a
        formatting language designed to be relatively unobtrusive. You may have
        seen some of it before---for example, discord formatting is also
        markdown-inspired. Some parts are marked <strong>[Future]</strong> if
        they don't work yet.
      </p>
      <details>
        <summary>
          <strong>Expand for more info on the formatting language</strong>
        </summary>
        <div dangerouslySetInnerHTML={{ __html: sanitized }} />
      </details>
    </section>
  );
}
