// The way back from putting things away: tasks that were archived, and a project taken off the list.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const [one, two, store] = ["one-", "two-", "store-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
const saved = (id, title, cwd, ago) =>
  fs.writeFileSync(path.join(store, `${id}.json`), JSON.stringify({ id, title, cwd, model: "fake-1", updated: Date.now() - ago }));
let app;

before(async () => {
  for (const [i, title] of ["first", "second", "third"].entries()) saved(`x${i}`, title, one, 1000 * (i + 1));
  app = await openApp({ agent, settings: { projects: [one, two], folded: [two], lang: "zh" }, env: { FAKE_STORE: store } });
});
after(async () => {
  await app.close();
  clean(one, two, store);
});

const row = (title) => `[...document.querySelectorAll('.line')].find(l => l.textContent.includes(${JSON.stringify(title)}))`;
const archive = async (title) => {
  await app.see("nav .line", title);
  await app.run(`${row(title)}.querySelector('[aria-label="归档"]').click()`);
  await app.gone("nav .line", title);
};

test("tasks archived one after the other come back together, also with Ctrl+Z", async () => {
  await archive("first");
  await app.see(".gone", "已归档 · first");
  await archive("second");
  await app.see(".gone", "已归档 2 个");
  await app.click(".gone button", "撤销");
  await app.see("nav .line", "first");
  await app.see("nav .line", "second");
  await app.gone(".gone");
  assert.deepEqual(app.settings().archived, []);

  await archive("first");
  await archive("third");
  // The words in the message box have their own way back.
  await app.type("some words");
  await app.key("z", 2);
  await app.see(".gone", "已归档 2 个");
  await app.run("document.querySelector('textarea').select()");
  await app.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 });
  await app.is("document.querySelector('textarea').value", "");
  await app.key("z", 2);
  await app.see("nav .line", "third");
  await app.see("nav .line", "first");
  await app.gone(".gone");
});

test("one that is opened again is not counted any more", async () => {
  await archive("first");
  await archive("second");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "second" });
  await app.see(".hit", "second");
  await app.key("Enter");
  await app.see("nav .line", "second");
  await app.see(".gone", "已归档 · first");
  await app.key("z", 2);
  await app.see("nav .line", "first");
  assert.deepEqual(app.settings().archived, []);
});

test("with the sidebar closed the way back lies over the page", async () => {
  await app.key("b", 2);
  await app.gone("nav");
  await app.click("header .title");
  await app.click(".menu:popover-open .entry", "归档");
  await app.see("main .gone", "已归档 · second");
  await app.key("z", 2);
  await app.gone(".gone");
  await app.key("b", 2);
  await app.see("nav .line", "second");
});

test("tasks that were used here come back to where they stood", async () => {
  for (const title of ["which one", "which two"]) {
    await app.key("n", 2);
    await app.type(title);
    await app.key("Enter");
    await app.see(".end");
  }
  await app.key("n", 2);
  const rows = "[...document.querySelectorAll('nav .line .row > .cut')].map(r => r.textContent)";
  // Both have left the front, so the project shows its latest five.
  const before = ["which two", "which one", "first", "second", "third"];
  await app.is(rows, before);
  await archive("which two");
  await archive("which one");
  await app.click(".gone button", "撤销");
  await app.is(rows, before);
  // One comes back beside the other that is still open.
  await app.run(`${row("which two")}.querySelector(".row").click()`);
  await app.see(".end");
  await app.key("n", 2);
  await archive("which one");
  await app.key("z", 2);
  await app.is(rows, before);
});

test("a project that was removed comes back where it stood, folded as it was, with its tasks", async () => {
  const names = "[...document.querySelectorAll('.project .folder')].map(p => p.textContent)";
  const both = [one, two].map((p) => path.basename(p));
  const remove = async (of) => {
    await app.run(
      `[...document.querySelectorAll('.project')].find(p => p.title === ${JSON.stringify(of)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 90, clientY: 200 }))`,
    );
    await app.click(".context .entry", "移除项目");
  };
  await remove(one);
  await app.is(names, [both[1]]);
  await app.see(".gone", `已移除 · ${both[0]}`);
  await app.key("z", 2);
  await app.is(names, both);
  await app.see("nav .line", "third");
  await remove(two);
  await app.is(names, [both[0]]);
  assert.deepEqual(app.settings().folded, []);
  await app.click(".gone button", "撤销");
  await app.is(names, both);
  await app.until("the file", () => app.settings().folded[0] === two);
  // It is a project again in every way: a task can start in it, and the next window has it too.

  await app.run(
    `[...document.querySelectorAll('.project')].find(p => p.title === ${JSON.stringify(two)}).querySelector('[aria-label="新任务"]').click()`,
  );
  await app.type("hello again");
  await app.key("Enter");
  await app.see("header", "hello again");
  await app.gone(".trouble");
  const { data } = app;
  await app.close(true);
  app = await openApp({ agent, data, env: { FAKE_STORE: store } });
  await app.is(names, both);
});
