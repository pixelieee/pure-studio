// A Markdown file as a document: its headings beside it, what it leads to, its tables, and comments on its words.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { headsOf, slugOf } from "../src/ui/pane/paper/heads.ts";
import { pathOf } from "../src/ui/talk/prose/near-path.ts";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const part = (i) => `## 第 ${i} 部分\n\n${"一段用来读的话。\n\n".repeat(12)}`;
const TEXT = `# 计划

先看[配置](../src/config.ts)，再看[第 4 部分](#第-4-部分)，别处是 [x](zzz:1)。

![图](pic/a.png)

| 名称 | 数量 |
|---|---|
| 甲 | 1 |

${[1, 2, 3, 4, 5].map(part).join("\n")}`;

test("headings count from the largest there is, without their marks", () => {
  assert.deepEqual(headsOf("## **A** `b`\n\ntext\n\n#### C\n\n###### D\n\n- # no"), [
    { level: 1, words: "A b" },
    { level: 3, words: "C" },
    { level: 3, words: "D" },
  ]);
  assert.equal(slugOf("What's new, 第 4 部分?"), "whats-new-第-4-部分");
});

test("an address is a path from the folder of the document, or from the project", () => {
  assert.equal(pathOf("../a%20b.md#x", "docs"), "docs/../a b.md");
  assert.equal(pathOf("/src/a.ts", "docs"), "src/a.ts");
  assert.equal(pathOf("C:/p/a.ts", "docs"), "C:/p/a.ts");
  assert.equal(pathOf("100%.md", ""), "100%.md");
});

test("a document leads to its parts, to files and pictures of the project, and shows a table over the window", async () => {
  fs.mkdirSync(path.join(project, "docs/pic"), { recursive: true });
  fs.writeFileSync(path.join(project, "docs/plan.md"), TEXT);
  fs.writeFileSync(path.join(project, "docs/pic/a.png"), Buffer.from(DOT, "base64"));
  await start("读一下");
  await app.click("header .aside");
  await app.tab("文件");
  await app.click(".leaf", "docs");
  await app.click(".leaf", "plan.md");
  await app.see(".paper [data-level='1']", "计划");
  await app.until("the picture", () => app.run("document.querySelector('.paper .inlaid img')?.naturalWidth === 1"));
  assert.equal(await app.run("document.querySelector('.paper').textContent.includes('[x](zzz:1)')"), true, "it stays as written");

  await app.is("document.querySelectorAll('.outline .ticks i').length", 6);
  const here = "document.querySelector('.outline [aria-current=true]').textContent";
  await app.is(here, "计划");
  await app.run("void [...document.querySelectorAll('.outline button')].find((b) => b.textContent === '第 3 部分').click()");
  await app.is(here, "第 3 部分");
  await app.run("void [...document.querySelectorAll('.paper .leads')].find((b) => b.textContent === '第 4 部分').click()");
  await app.is(here, "第 4 部分");
  const top =
    "Math.round(document.querySelectorAll('.paper [data-level]')[4].getBoundingClientRect().top - document.querySelector('.paper').getBoundingClientRect().top)";
  await app.until("the part is at the top", async () => Math.abs((await app.run(top)) - 20) < 3);

  await app.run("void document.querySelector('.tabled > .round').click()");
  await app.see("dialog[open] .sheet-whole td", "甲");
  await app.key("Escape");
  await app.gone("dialog[open] .sheet-whole");

  await app.run("void [...document.querySelectorAll('.paper .leads')].find((b) => b.textContent === '配置').click()");
  await app.see(".sheet:not([hidden]) .path .link", "config.ts");
});

test("a comment on words of a file names the file", async () => {
  await app.click(".tab [role=tab]", "plan.md");
  // The button goes when the words move, so they have to stand still before they are selected.
  await app.run("void document.querySelector('.sheet:not([hidden]) .paper').scrollTo(0, 0)");
  await app.is("document.querySelector('.outline [aria-current=true]').textContent", "计划");
  await app.run(`(() => {
    const p = document.querySelector(".sheet:not([hidden]) .paper [data-level='1']");
    getSelection().selectAllChildren(p);
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  })()`);
  await app.click(".reads .quote", "评论");
  await app.see(".reads .remark textarea");
  await app.call("Input.insertText", { text: "写短一点" });
  await app.key("Enter");
  await app.see(".quotes .cut", "docs/plan.md:");
  await app.see(".quotes .words", "写短一点");
});
