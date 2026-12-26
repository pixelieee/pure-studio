import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { openApp } from "./window.mjs";

// Node's own prompt is the shell here: it is on every machine and reads nothing of the user's.
const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "studio-shell-")));
const app = await openApp({
  agent: path.resolve("test/fake-pure.mjs"),
  settings: { projects: [project], lang: "zh", theme: "light" },
  env: { PURE_STUDIO_SHELL: process.execPath, NODE_REPL_HISTORY: "", NO_COLOR: "1" },
});
after(async () => {
  await app.close();
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const shows = (what) =>
  app.until(`"${what}" in the terminal`, async () =>
    (await app.run("document.querySelector('.xterm-rows')?.innerText ?? ''")).includes(what),
  );
const line = async (text) => {
  await app.call("Input.insertText", { text });
  await app.key("Enter");
};
const toggle = () =>
  app.call("Input.dispatchKeyEvent", { type: "keyDown", key: "`", code: "Backquote", windowsVirtualKeyCode: 192, modifiers: 2 });
const typesIn = (selector) =>
  app.until(`the keyboard in ${selector}`, () => app.run(`!!document.activeElement.closest(${JSON.stringify(selector)})`));

test("a terminal runs in the project, keeps its keys, and stays while another tab is in front", async () => {
  await app.see("h1");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now");
  await toggle();
  await typesIn(".shell");
  await shows(">");
  await line("process.cwd().split(/[\\\\/]/).at(-1) + '!'");
  await shows(`${path.basename(project)}!`);

  // Esc and Ctrl+N are the shell's: the task goes on, and is still the one in front.
  await app.key("Escape");
  await app.key("n", 2);
  await line("6 * 7");
  await shows("42");
  assert.equal(await app.run("!!document.querySelector('.now')"), true);

  await app.click(".tabs button", "文件");
  await app.gone(".shell");
  await app.click(".tabs button", "终端");
  await shows("42");
  await toggle();
  await app.gone(".shell");
  await typesIn("#message");
});

test("a shell that ended starts again with Enter", async () => {
  await toggle();
  await typesIn(".shell");
  await line(".exit");
  await shows("已结束，按 Enter 重新打开");
  await app.key("Enter");
  await app.until("an empty screen", async () => !(await app.run("document.querySelector('.xterm-rows').innerText")).includes("42"));
  await shows(">");
  await line("'again'.toUpperCase()");
  await shows("AGAIN");
});
