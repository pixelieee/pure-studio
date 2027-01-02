// A document saved as another format: a PDF, a Word file and a web page, each whole by itself.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import JSZip from "jszip";
import { pageOf } from "../src/ui/saving/document/page.ts";
import { drawnIn, nameOf } from "../src/ui/saving/document/pictures.ts";
import { columnsOf, wordOf } from "../src/ui/saving/document/word.ts";
import { blocks } from "../src/ui/talk/prose/markdown.ts";
import { app, openShared, project } from "./shared.mjs";

openShared();

const DOT = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const TEXT = `# Plan <b> & "more"

See [the table](#the-table) and [the web](https://example.com/?a=1&b=2), not [this file](../src/a.ts). \`x < y\`

![Logo](logo.png) ![Gone](gone.png)

- [x] done
- [ ] open
  1. inner

7. seven

> Quoted **strong**

\`\`\`js
if (a < b) run();
\`\`\`

## The table

| Name | Days |
|---|---:|
| Ann | 2 |
`;
const list = blocks(TEXT);
const pictures = new Map([["near logo.png", { url: DOT, w: 3000, h: 1000 }]]);

test("a document as a page: its words are no markup, and nothing in it leads to another file", () => {
  const page = pageOf(list, pictures, 'Plan "1"', "zh");
  assert.match(page, /<title>Plan &quot;1&quot;<\/title>/);
  assert.match(page, /<h1 id="plan-b--more">Plan &lt;b&gt; &amp; &quot;more&quot;<\/h1>/);
  assert.match(page, /<a href="#the-table">the table<\/a>/);
  assert.match(page, /<h2 id="the-table">/);
  assert.match(page, /href="https:\/\/example\.com\/\?a=1&amp;b=2"/);
  assert.match(page, /not this file\. <code>x &lt; y<\/code>/);
  assert.match(page, /<img src="data:image\/png;base64,[^"]+" alt="Logo"[^>]*> Gone/);
  assert.match(page, /<li class="tick"><input[^>]* checked>done<\/li>/);
  assert.match(page, /<ol start="7">/);
  assert.match(page, /<td style="text-align:right">2<\/td>/);
  assert.doesNotMatch(page, /<script|src="(?!data:)/);
});

test("a document as a Word file: what Word knows is its own there", async () => {
  const zip = await JSZip.loadAsync(await wordOf(list, pictures, "Plan"));
  const [words, links] = await Promise.all(["word/document.xml", "word/_rels/document.xml.rels"].map((f) => zip.file(f).async("string")));
  assert.match(words, /<w:pStyle w:val="Heading1"\/>/);
  assert.match(words, /Plan &lt;b&gt; &amp; /);
  assert.match(words, /<w:hyperlink [^>]*w:anchor="(head\d+)"/);
  const anchor = /w:anchor="(head\d+)"/.exec(words)[1];
  assert.match(words, new RegExp(`<w:bookmarkStart [^>]*w:name="${anchor}"`), "the link finds its heading");
  assert.match(links, /https:\/\/example\.com\/\?a=1&amp;b=2/);
  assert.match(words, /☑/);
  assert.match(words, /☐/);
  assert.match(words, /<w:tblHeader\/>/);
  assert.equal(Object.keys(zip.files).filter((f) => /^word\/media\/./.test(f)).length, 1);
  const [, w, h] = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(words).map(Number);
  assert.ok(w <= 11906 * 635 && Math.abs(w / h - 3) < 0.05, "a large picture fits on the paper and keeps its shape");
});

test("the columns of a table share the paper by what is in them", () => {
  const [a, b] = columnsOf(
    [
      ["Name", "What"],
      ["A", "很长的一段说明，写了很多很多的字，要占大部分的宽度"],
    ],
    2,
    9000,
  );
  assert.ok(b > 4 * a && a + b <= 9000 && a > 800, `${a} ${b}`);
});

test("what is drawn in a document is found wherever it stands", () => {
  const all = drawnIn(blocks("- ![a](a.png)\n\n> | x |\n> |---|\n> | **![b](b.png)** |\n\n```mermaid\nflowchart LR\n```\n"));
  assert.deepEqual(all.map(nameOf), ["near a.png", "near b.png", "mermaid flowchart LR"]);
});

test("a document is saved from its menu, also as it is just being edited", async () => {
  fs.mkdirSync(path.join(project, "docs"), { recursive: true });
  fs.writeFileSync(path.join(project, "docs/logo.png"), Buffer.from(DOT.split(",")[1], "base64"));
  fs.writeFileSync(path.join(project, "docs/plan.md"), TEXT);
  await app.click(".row", "整理导入顺序");
  await app.click("header .aside");
  await app.tab("文件");
  await app.click(".leaf", "docs");
  await app.click(".leaf", "plan.md");
  await app.see(".paper h3", "Plan");
  const saved = async (kind, ending) => {
    const file = path.join(app.data, `plan.${ending}`);
    fs.rmSync(file, { force: true });
    await app.click("[aria-label='保存为其他格式']");
    await app.click(".menu .entry", kind);
    await app.until(file, () => fs.existsSync(file) && fs.statSync(file).size > 0);
    return fs.readFileSync(file);
  };
  const pdf = (await saved("PDF", "pdf")).toString("latin1");
  assert.match(pdf, /^%PDF-/);
  assert.match(pdf, /\/Outlines/, "its headings are its outline");
  await JSZip.loadAsync(await saved("Word", "docx"));
  assert.match((await saved("HTML", "html")).toString(), /<img src="data:image\/png/);

  await app.click(".seg button", "编辑");
  await app.see(".is-edited [data-level='1']", "Plan");
  await app.run(
    `{ const h = document.querySelector(".is-edited [data-level='1']"); h.closest("[contenteditable]").focus(); getSelection().selectAllChildren(h); getSelection().collapseToEnd(); }`,
  );
  await app.call("Input.insertText", { text: " new" });
  assert.match((await saved("HTML", "html")).toString(), /&quot;more&quot; new<\/h1>/);
});
