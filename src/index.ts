// import { readFileSync, writeFileSync } from "fs";
import { parse } from "./marked/marked";

const HEADER = `<!doctype html>
<html lang="en">
  <head>
    <link rel="stylesheet" type="text/css" href="./texting.css" />
    <link rel="stylesheet" type="text/css" href="./local.css" />
    <title>Workskin preview</title>
  </head>
  <body>
    <div id="workskin" class="light">`;
const FOOTER = `
  </div></body>
</html>`;

async function main() {
  const file = "example/example.md";
  //const raw = readFileSync(file, "utf8");
  const out = await parse(`${file}`); //raw);
  /*writeFileSync*/
  console.log("example/example.html", `${HEADER}${out}${FOOTER}`);
}

main();
