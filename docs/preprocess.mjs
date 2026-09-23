export const transform = (literal) => {
  const [header, ...rest] = literal.split("\n");
  // [pov: Character, Character Alias 1, Character Alias 2] [heading]
  const regex = new RegExp("^\\[pov:(.*?)\\](?:\\s+\\[(.*?)\\])?$");
  const match = regex.exec(header.trim());
  const rawPOV = match
    ? match[1].split(",").map((s) => s.replaceAll('"', "'").trim())
    : [];
  const rawHeader = match
    ? (match[2] ?? "").trim()
    : `Invalid header: '${header.trim()}'`;

  let curChar = undefined;
  const transformedRest = rest.reduce((acc, line) => {
    //
    acc.push(line);
    return acc;
  });

  return `[phoneHeader pov="${rawPOV.join(",")}"]${rawHeader}[/phoneHeader]\n\n${rest.join("\n")}`;
};
