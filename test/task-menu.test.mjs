// The one menu of a task: the same in the list and in the title bar, with what can't be done now in grey.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const right = (row) =>
  app.run(
    `[...document.querySelectorAll('.line')].find(l => l.textContent.includes('${row}')).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 300 }))`,
  );
const entries = () =>
  app.run(
    "[...document.querySelectorAll('.context .entry')].map(e => (e.disabled ? '- ' : '') + e.innerText.replace(/\\s+/g, ' ').trim())",
  );
const shut = async () => {
  await app.key("Escape");
  await app.gone(".context");
};
const WHOLE = ["改名 F2", "置顶 Ctrl+Alt+P", "标为未读 Ctrl+Shift+U", "复制对话", "归档 Ctrl+Shift+A"];

test("the list and the title bar have the same menu", async () => {
  await start("which menu");
  await app.see(".end");
  await right("which menu");
  await app.see(".context");
  assert.deepEqual(await entries(), WHOLE);
  // What it is for stays lit.
  await app.is("document.querySelector('[data-menu]').textContent.includes('which menu')", true);
  await shut();
  await app.is("document.querySelectorAll('[data-menu]').length", 0);
  await app.click("header .title");
  await app.see(".context");
  assert.deepEqual(await entries(), WHOLE);
  await shut();
});

test("what can't be done now is grey and says why", async () => {
  // Saved, but not open in this window.
  await right("整理导入顺序");
  await app.see(".context");
  assert.deepEqual(await entries(), ["改名 F2", "置顶 Ctrl+Alt+P", "- 标为未读 未打开", "- 复制对话 未打开", "归档 Ctrl+Shift+A"]);
  await shut();

  await start("wait here");
  await app.see(".now");
  await app.click("header .title");
  await app.see(".context .entry:disabled", "归档运行中");
  // Its keys do nothing either, in the menu and without it.
  await app.key("A", 10);
  await app.see(".context");
  await shut();
  await app.key("A", 10);
  await app.see(".now");
  // An open menu follows what goes on.
  await app.click("header .title");
  await app.see(".context .entry:disabled", "归档运行中");
  // By a script: a click with the mouse closes the menu first. It stands for a task that ends by itself.
  await app.run("document.querySelector('.send').click()");
  await app.gone(".context .entry:disabled");
  await app.see(".context .entry", "归档Ctrl+Shift+A");
  await shut();
});

test("the keys act on the task in front, and in a menu on the one it is for", async () => {
  await app.key("U", 10);
  await app.see("nav .line .dot");
  await app.key("U", 10);
  await app.gone("nav .line .dot");
  await app.key("p", 3);
  await app.see("nav .group", "已置顶");
  await app.until("the pin", () => app.settings().pinned.length === 1);
  await app.key("p", 3);
  await app.gone("nav .group", "已置顶");
  await app.key("F2");
  await app.see("input.name");
  await app.key("Escape");
  await app.gone("input.name");

  await right("which menu");
  await app.see(".context");
  await app.key("A", 10);
  await app.gone("nav .line", "which menu");
  await app.see("header .title", "wait here");
  await app.key("A", 10);
  await app.see(".gone", "已归档 2 个");
  await app.see("h1", "接下来做什么");
});

test("what is copied from a menu is said, and also when it could not be", async () => {
  // The clipboard of the computer stays as it is.
  await app.run("navigator.clipboard.writeText = (text) => ((window.taken = text), window.refuses ? Promise.reject() : Promise.resolve())");
  await start("which copy");
  await app.see(".end");
  const copy = async () => {
    await app.click("header .title");
    await app.click(".context .entry", "复制对话");
  };
  await copy();
  await app.see(".copied", "已复制");
  assert.match(await app.run("window.taken"), /which copy/);
  await app.gone(".copied p");
  await app.run("window.refuses = true");
  await copy();
  await app.see(".copied", "没能复制");
});
