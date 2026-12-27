// The pane beside the page of a new task, and what of it the task takes over that begins there.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "desk-")));
const [one, two] = ["one", "two"].map((name) => path.join(root, name));
for (const dir of [one, two]) fs.mkdirSync(dir);
const store = path.join(root, "store");
fs.mkdirSync(store);
const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: one });
git("init", "-q");
fs.writeFileSync(path.join(one, "list.txt"), "first\nsecond\n");
git("add", ".");
git("commit", "-qm", "first");
fs.writeFileSync(path.join(one, "list.txt"), "first\nchanged\n");

const app = await openApp({
  agent,
  settings: { projects: [one, two], last: one, lang: "zh", theme: "light" },
  env: { FAKE_STORE: store, PURE_STUDIO_SHELL: process.execPath, NODE_REPL_HISTORY: "", NO_COLOR: "1" },
});
after(async () => {
  await app.close();
  clean(root);
});
const tabs = () => app.run("[...document.querySelectorAll('.tab [role=tab]')].map(t => t.textContent)");
const screen = "document.querySelector('.xterm-rows')?.innerText ?? ''";
const begin = async (project) => {
  await app.run(
    `[...document.querySelectorAll(".project")].find(p => p.title === ${JSON.stringify(project)}).querySelector('[aria-label="新任务"]').click()`,
  );
  await app.see(".where", path.basename(project));
};

test("what was opened beside the page of a new task goes along with the task that begins there", async () => {
  await app.see(".where", "one");
  await app.gone(".review");
  await app.click("header .aside");
  await app.see(".review .opener", "终端");
  await app.click(".review .opener", "终端");
  await app.until("the shell", async () => (await app.run(screen)).includes(">"));
  await app.call("Input.insertText", { text: "6 * 7" });
  await app.key("Enter");
  await app.until("42", async () => (await app.run(screen)).includes("42"));

  // Another project has a pane of its own.
  await begin(two);
  await app.gone(".review");
  await begin(one);
  await app.see(".review .tab");

  await app.type("which one");
  await app.key("Enter");
  await app.see(".mine", "which one");
  assert.equal((await tabs()).length, 1);
  await app.until("the same shell", async () => (await app.run(screen)).includes("42"));
  await begin(one);
  await app.gone(".review");
});

test("a comment on a change there is the first message of a task", async () => {
  await begin(one);
  await app.key("d", 10);
  await app.see(".lines tr", "changed");
  const [x, y] = await app.run(`(() => {
    const r = [...document.querySelectorAll(".lines tr")].find(e => e.textContent.includes("changed")).getBoundingClientRect();
    return [r.x + 120, r.y + r.height / 2];
  })()`);
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await app.click(".mark-line.seen");
  await app.see(".comment textarea");
  await app.call("Input.insertText", { text: "which word is this" });
  await app.key("Enter");
  await app.type("half a sentence");
  await app.click(".deal .main", "发送 1 条评论");
  await app.see(".mine", "which word is this");
  await app.gone(".deal .main", "条评论");
  // It goes by what the user said, not by the line that is about; also once the agent has no name for it.
  const named = () => app.run("['header .title', 'nav .row[aria-current=true] .cut'].map(s => document.querySelector(s).textContent)");
  assert.deepEqual(await named(), ["which word is this", "which word is this"]);
  await app.see(".end");
  await app.until("the agent has it too", () =>
    fs
      .readdirSync(store)
      .some((f) => f.endsWith(".json") && fs.readFileSync(path.join(store, f), "utf8").includes('"title":"which word is this"')),
  );
  assert.deepEqual(await named(), ["which word is this", "which word is this"]);
  // What was begun in the message box goes along.
  await app.is("document.querySelector('#message').value", "half a sentence");
  await begin(one);
  await app.is("document.querySelector('#message').value", "");
  await app.click("nav .row", "which word is this");
  await app.see(".review", "changed");
});

test("who begins a task beside all changes goes on seeing them, until the task changes a file itself", async () => {
  const scope = "document.querySelector('.sub .name').textContent";
  const away = async () => {
    await app.tab("文件");
    await app.gone(".sheet:not([hidden]) .lines");
    await app.tab("改动");
  };
  await begin(one);
  await app.key("d", 10);
  await app.see(".lines tr", "changed");
  await app.type("which of them is wrong");
  await app.key("Enter");
  await app.see(".sub .pick", "全部未提交的改动"); // its own are known by now
  await away();
  await app.is(scope, "全部未提交的改动");
  await app.see(".lines tr", "changed");
  await begin(one);
  await app.click("nav .row", "which of them is wrong");
  await app.see(".lines tr", "changed");
  await app.is(scope, "全部未提交的改动");

  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test"); // so it is known what was there before
  fs.writeFileSync(path.join(one, "new.txt"), "from the task\n");
  await app.key("Escape");
  await app.see(".changed", "new.txt");
  await app.is(scope, "全部未提交的改动"); // not under the eyes of the reader
  await away();
  await app.is(scope, "这个任务的改动");
});
