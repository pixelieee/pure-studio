// The list over the message box, in the built app: files after "@", commands after "/".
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

test("a list closed with Esc does not keep the other one shut in the same place", async () => {
  await fresh();
  await app.type("/");
  await app.see(".offers .hit");
  await app.key("Escape");
  await app.gone(".offers .hit");
  await app.run("document.querySelector('#message').select()");
  await app.type("@store");
  await app.is(names, ["store.ts", "store-view.tsx"]);
  await app.key("Escape");
});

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
  await app.see(".note .go-on", "继续");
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
  await app.click(".menu .entry", "提及文件");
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

const ids = "[...document.querySelectorAll('.offers .hit small')].map(e => e.textContent)";

test("a slash offers what can be done now, by its name or its word", async () => {
  await fresh();
  await app.type("/");
  await app.is(ids, ["/plan", "/swarm"]);
  await app.type("swarm");
  await app.is(ids, ["/swarm"]);
  await app.key("Enter");
  await app.see(".swarm");
  await app.is(text, "");
  await app.type("/pl");
  await app.key("Tab");
  await app.see(".pick", "计划模式");
  await app.type("/");
  await app.see(".offers .hit", "手动批准");
  await app.see(".offers .hit", "关闭 Swarm");
  await app.key("Enter");
  await app.see(".pick", "手动批准");
  await app.type("/swarm");
  await app.key("Enter");
  await app.gone(".swarm");
});

test("the commands of a task: its name, its changes, away with it, and a new one", async () => {
  await fresh();
  await app.type("which task");
  await app.key("Enter");
  await app.see(".end");
  await app.type("/");
  await app.is(ids, ["/btw", "/plan", "/swarm", "/diff", "/rename", "/archive", "/new"]);
  await app.click(".offers .hit", "查看改动");
  await app.see(".review");
  await app.type("/rename");
  await app.is(ids, ["/rename"]);
  await app.key("Enter");
  await app.is("document.activeElement.className", "name");
  await app.key("Escape");
  await app.type("/arch");
  await app.is(ids, ["/archive"]);
  await app.key("Enter");
  await app.see("h1", "接下来做什么");
});

test("a command does not run away with a path, or with what stands after it", async () => {
  await fresh();
  await app.type("which wait");
  await app.key("Enter");
  await app.see(".end");
  await app.type("/n");
  await app.see(".offers");
  await app.type("one/a.ts which");
  await app.gone(".offers");
  await app.key("Enter");
  await app.see(".mine", "/none/a.ts which");
});

test("a side question is answered beside the conversation, and is given back when it can't be", async () => {
  await fresh();
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.type("/顺便");
  await app.key("Enter");
  await app.is(text, "/btw ");
  await app.key("Enter");
  await app.is(text, "/btw ");
  await app.type("改了哪个文件？");
  await app.key("Enter");
  await app.see(".mine.side", "改了哪个文件？");
  await app.see(".reply", "src/config.ts");
  await app.see(".now");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.is("document.querySelectorAll('.mine.side').length", 1);
  await app.type("/btw mute");
  await app.key("Enter");
  await app.see(".trouble", "没有回答");
  await app.is(text, "/btw mute");
  await app.is("document.querySelectorAll('.mine.side').length", 1);
});

test("skills are one more group: chosen by name, they take words and start the message", async () => {
  await fresh();
  await app.type("/");
  await app.see(".offers h6", "技能");
  await app.is("[...document.querySelectorAll('.offers h6')].map(e => e.textContent)", ["命令", "技能"]);
  await app.is("[...document.querySelectorAll('.offers section:last-child .base')].map(e => e.textContent)", ["release-notes", "deploy"]);
  await app.type("notes");
  await app.is(names, ["release-notes"]);
  await app.gone(".offers h6");
  await app.key("Enter");
  await app.is(text, "/skill:release-notes ");
  await app.type("1.2");
  await app.key("Enter");
  await app.see(".prose", "照 release-notes 1.2 的步骤做完了");
  await app.see(".mine", "/skill:release-notes 1.2");
});

test("while a task runs no skill is offered, and an older pure has none", async () => {
  await fresh();
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.type("/");
  await app.see(".offers .hit", "顺便提问");
  await app.gone(".offers h6");
  const older = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, env: { FAKE_OLD: "1" } });
  try {
    await older.see(".pick", "fake-1");
    await older.type("/");
    await older.is(ids, ["/plan"]);
    await older.is("window.studio.ask('t1', { type: 'skills' }).catch(e => e.message.includes('unknown type'))", true);
    await older.is("document.querySelectorAll('.offers h6, .trouble').length", 0);
  } finally {
    await older.close();
  }
});
