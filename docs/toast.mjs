import { marker } from "./marked.mjs";
import { transform } from "./preprocess.mjs";
const { Editor } = toastui;

function div(entering, className) {
  return {
    type: entering ? "openTag" : "closeTag",
    tagName: "div",
    outerNewLine: true,
    ...(entering ? { classNames: [className] } : {}),
  };
}

const phone = (node) => {
  // $$phone
  const html = marker.parse(transform(node.literal));
  const clean = DOMPurify.sanitize(html);

  return [
    div(true, "phone"),
    { type: "html", content: clean },
    div(false, "phone"),
  ];
};

export function createEditor(element) {
  return new Editor({
    // Where to put the editor
    el: element,
    previewStyle: "vertical",
    initialEditType: "wysiwyg",
    customHTMLRenderer: { phone },
  });
}
