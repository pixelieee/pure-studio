// A document of the project is edited where it stands, and is in its file a moment later.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project } from "./shared.mjs";

openShared();

const TEXT = `# Plan

First *words* here,
over two lines.

- [ ] one
- [ ] two

| a | b |
|---|---|
| 1 | 2 |

## Middle

${"A line to read.\n\n".repeat(30)}## End
`;
const file = path.join(project, "docs/plan.md");
const now = () => fs.readFileSync(file, "utf8");
const has = (text) => app.until(text, () => now().includes(text));
const say = (text) => app.call("Input.insertText", { text });
/** Puts the cursor at the end of the block with these words, as a click there does. */
const at = (words) =>
  app.run(`{
    const all = [...document.querySelectorAll(".is-edited :is(p, h3, h4, th, td, code)")];
    const box = all.find((e) => e.textContent.includes(${JSON.stringify(words)}));
    box.closest("[contenteditable]").focus();
    getSelection().selectAllChildren(box);
    getSelection().collapseToEnd();
  }`);
const choose = (words) =>
  app.run(`{
    const walk = document.createTreeWalker(document.querySelector(".is-edited .prose"), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const i = walk.currentNode.data.indexOf(${JSON.stringify(words)});
      if (i < 0) continue;
      getSelection().setBaseAndExtent(walk.currentNode, i, walk.currentNode, i + ${words.length});
      break;
    }
  }`);

test("what is typed into a document is in its file, and nothing else changes there", async () => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, TEXT);
  await app.click(".row", "整理导入顺序");
  await app.click("header .aside");
  await app.tab("文件");
  await app.click(".leaf", "docs");
  await app.click(".leaf", "plan.md");
  await app.see(".paper", "Plan");
  await app.click(".seg button", "编辑");
  await app.see(".format");
  await at("Plan");
  await say(" B");
  await has("# Plan B\n");
  assert.equal(now(), TEXT.replace("# Plan", "# Plan B"));
  await app.is("document.querySelector('.outline .heads button').textContent", "Plan B");
  // A new item of a list, by the keyboard.
  await at("one");
  await app.key("Enter");
  await say("new");
  await has("- [ ] new\n");
  await app.run("void document.querySelector('.is-edited li input').click()");
  await has("- [x] one\n- [ ] new\n- [ ] two\n");
});

test("the bar changes how words look and what they are", async () => {
  await choose("here");
  await app.click(".format [data-does=strong]");
  await has("First *words* **here**,\nover two lines.");
  await app.is("document.querySelector('.format [data-does=strong]').ariaPressed", "true");
  const side = await app.run("document.querySelector('.row').getBoundingClientRect().right");
  await app.key("b", 2);
  await has("First *words* here,\n");
  assert.equal(await app.run("document.querySelector('.row').getBoundingClientRect().right"), side, "the key was for the words");
  await choose("here");
  await app.click(".format [data-does=link]");
  await app.is("document.activeElement.closest('.format') !== null", true);
  await say("../README.md");
  await app.key("Enter");
  await has("First *words* [here](../README.md),\n");
  await at("End");
  await app.click(".format .pick");
  await app.click(".format .menu .entry", "标题 1");
  await has("\n# End\n");
  await app.key("z", 2);
  await has("\n## End\n");
  // Signs as in a file become what they mean.
  await app.key("Enter");
  for (const sign of ["-", " ", "a ", "*", "*", "b", "*", "*"]) await say(sign);
  await has("\n## End\n\n- a **b**\n");
});

test("the way it is shown changes, the place does not", async () => {
  const top = `[...document.querySelectorAll(".paper .prose > *")].findIndex((e) => e.getBoundingClientRect().bottom > document.querySelector(".paper").getBoundingClientRect().top)`;
  await app.run("void (document.querySelector('.paper').scrollTop = 700)");
  const block = await app.run(top);
  assert.ok(block > 5);
  await app.click(".seg button", "预览");
  await app.gone(".format");
  assert.equal(await app.run(top), block);
  await app.is("document.querySelector('.paper .prose').textContent.includes('Plan B')", true);
  await app.click(".seg button", "编辑");
  await app.see(".format");
  assert.equal(await app.run(top), block);
});

test("when the file changes meanwhile, the user says which text stays", async () => {
  // Nothing is open here: it comes in by itself.
  const look = () => app.run("void dispatchEvent(new Event('focus'))");
  fs.writeFileSync(file, now().replace("- [ ] two", "- [ ] three"));
  await look();
  await app.until("the new text", () => app.run("document.querySelector('.is-edited').textContent.includes('three')"));
  const theirs = now().replace("- [ ] three", "- [ ] four");
  await at("End");
  await say(" mine");
  fs.writeFileSync(file, theirs);
  await app.see(".clash", "文件已被其他程序修改");
  if (process.env.SHOT) await app.shot(`${process.env.SHOT}clash.png`);
  assert.equal(now(), theirs);
  await app.click(".clash button", "保留我的修改");
  await has("## End mine");
  await app.gone(".clash");
  assert.ok(now().includes("- [ ] three"));
  await say("!");
  fs.writeFileSync(file, theirs);
  await app.click(".clash button", "载入新内容");
  await app.gone(".clash");
  await app.until("their text", () => app.run("document.querySelector('.is-edited').textContent.includes('four')"));
  assert.equal(now(), theirs);
});
