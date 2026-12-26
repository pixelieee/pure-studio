// The list over the message box, in the built app: files after "@".
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
const put = (name) => {
  fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
  fs.writeFileSync(path.join(project, name), name);
};
let app;

before(async () => {
  for (const f of ["src/store.ts", "src/ui/store-view.tsx", "docs/my notes.md", "docs/which.md", "README.md"]) put(f);
  for (let i = 0; i < 40; i++) put(`many/entry-${i}.ts`);
  const git = (...args) => execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@b", ...args], { cwd: project, stdio: "pipe" });
  git("init", "-q");
  git("add", ".");
  git("commit", "-qm", "first");
  put("src/changed.ts");
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" } });
});
after(async () => {
  await app.close();
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const text = "document.querySelector('#message').value";
const names = "[...document.querySelectorAll('.offers .hit .base')].map(e => e.textContent)";
const chosen = "document.querySelector('.offers [aria-selected=true] .base')?.textContent";
/** An empty box, of a new task. */
const fresh = async () => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.run("document.querySelector('#message').select()");
  await app.run("document.execCommand('delete')");
  await app.is(text, "");
};

test("a file is found by its name and put into the text, by the keys", async () => {
  await fresh();
  await app.type("看看 @");
  await app.is(chosen, "changed.ts");
  await app.type("store");
  await app.is(names, ["store.ts", "store-view.tsx"]);
  await app.key("ArrowDown");
  await app.is(chosen, "store-view.tsx");
  await app.key("ArrowDown");
  await app.is(chosen, "store.ts");
  await app.key("Enter");
  await app.is(text, "看看 @src/store.ts ");
  await app.gone(".offers");
  await app.type("和 @notes");
  await app.see(".offers .base", "my notes.md");
  await app.key("Tab");
  await app.is(text, '看看 @src/store.ts 和 @"docs/my notes.md" ');
  await app.is("document.activeElement.id", "message");
  await app.key("z", 2);
  await app.is(text, "看看 @src/store.ts 和 @notes");
});

test("Enter right after the letters is for these letters, and sends where no file fits", async () => {
  await fresh();
  await app.type("@");
  await app.see(".offers");
  await app.type("readme");
  await app.key("Enter");
  await app.is(text, "@README.md ");
  await app.type("which @nobody");
  await app.key("Enter");
  await app.see(".mine", "@README.md which @nobody");
  await app.see(".end");
});

test("Esc closes the list, keeps the text and stops nothing; the next word opens it again", async () => {
  await fresh();
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.type("@sto");
  await app.see(".offers");
  await app.key("Escape");
  await app.gone(".offers");
  await app.type("re");
  await app.type(" @view");
  await app.see(".offers .base", "store-view.tsx");
  await app.is(text, "@store @view");
  await app.is("document.querySelectorAll('.now').length", 1);
  await app.key("Escape");
  await app.gone(".offers");
  await app.key("Escape");
  await app.see(".note", "已停止");
});

test("a list closed with Esc is closed for that text only, and none stays open over another one", async () => {
  await fresh();
  await app.type("which one");
  await app.key("Enter");
  await app.see(".end");
  await app.type("@which");
  await app.see(".offers", "which.md");
  await app.key("Escape");
  await app.key("Enter");
  await app.is("document.querySelectorAll('.end').length", 2);
  await app.type("@");
  await app.see(".offers");
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.gone(".offers");
  await app.type("@");
  await app.see(".offers");
});

test("a click chooses, a click elsewhere closes, and the button offers files too", async () => {
  await fresh();
  await app.type("a");
  await app.click(".adds");
  await app.click(".menu .entry", "文件");
  await app.is(text, "a @");
  await app.see(".offers .hit", "README.md");
  await app.run("document.querySelector('#message').blur()");
  await app.gone(".offers");
  await app.type("read");
  await app.is(names, ["README.md"]);
  await app.click(".offers .hit");
  await app.is(text, "a @README.md ");
  await app.is("document.activeElement.id", "message");
});

test("an input method keeps its keys and its letters", async () => {
  await fresh();
  await app.type("@");
  await app.is(chosen, "changed.ts");
  await app.call("Input.imeSetComposition", { text: "sto", selectionStart: 3, selectionEnd: 3 });
  await app.is(text, "@sto");
  await app.key("ArrowDown");
  // Without a character of its own, as an input method leaves it.
  await app.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await app.is(chosen, "changed.ts");
  await app.call("Input.insertText", { text: "store" });
  await app.is(names, ["store.ts", "store-view.tsx"]);
  await app.is(text, "@store");
  await app.key("Escape");
});

test("the list is whole in the smallest window, and covers neither the text nor the title bar", async () => {
  await fresh();
  await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  try {
    await app.until("the small page", () => app.run("innerHeight === 480"));
    await app.type("@entry");
    await app.see(".offers", "entry-1.ts");
    const [list, box] = await app.run("['.offers', '#message'].map(s => document.querySelector(s).getBoundingClientRect().toJSON())");
    assert.ok(list.top >= 44 && list.bottom <= box.top && list.height > 100, JSON.stringify([list, box]));
    for (let i = 0; i < 12; i++) await app.key("ArrowDown");
    const seen = `(() => {
      const [row, list] = ['.offers [aria-selected=true]', '.offers'].map(s => document.querySelector(s).getBoundingClientRect());
      return row.top >= list.top && row.bottom <= list.bottom;
    })()`;
    await app.is(seen, true);
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});
