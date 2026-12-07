export function asRawMd(raw: string): string {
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
