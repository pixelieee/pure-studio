// The quiet line at the end of a task: when it may be there, and that it comes once.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { allCommitted, hintFor } from "../src/ui/talk/hints.ts";
import { EMPTY } from "../src/ui/talk/thread.ts";
import { openApp } from "./window.mjs";

const end = { kind: "end", id: 7, at: 1, took: 1, edited: true };
const over = (more = {}) => ({ ...EMPTY, items: [{ kind: "text", id: 6, text: "a" }, end], ...more });

test("a line only for a task that came to its own end, and one reason at a time", () => {
  assert.deepEqual(hintFor(over(), { committed: true, percent: 90 }), { kind: "tidy", end: 7 });
  assert.deepEqual(hintFor(over(), { committed: false, percent: 75 }), { kind: "long", end: 7 });
  assert.equal(hintFor(over(), { committed: false, percent: 74 }), null);
  const always = { committed: true, percent: 90 };
  assert.equal(hintFor(EMPTY, always), null);
  assert.equal(hintFor(over({ running: true }), always), null);
  assert.equal(hintFor(over({ asks: [{ kind: "question", id: "q", agent: "agent", questions: [] }] }), always), null);
  const note = { kind: "note", id: 6, tone: "plain", note: "interrupted", detail: "" };
  assert.equal(hintFor(over({ items: [note, end] }), always), null);
  assert.equal(hintFor(over({ items: [end, { ...note, id: 8, tone: "bad", note: "failed" }] }), always), null);
});

test("committed: the task changed something, and none of it is left", () => {
  const file = (name) => ({ path: name, diff: "", added: 1, removed: 0 });
  assert.equal(allCommitted(null, []), false);
  assert.equal(allCommitted([], []), false);
  assert.equal(allCommitted([file("a"), file("b")], [file("b")]), false);
  assert.equal(allCommitted([file("a")], [file("other")]), true);
});

/** The window on a project with one file in its only commit. */
async function opened() {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: project, stdio: "ignore" });
  git("init", "-q");
  fs.writeFileSync(path.join(project, "a.txt"), "a\n");
  git("add", ".");
  git("commit", "-qm", "a");
  const app = await openApp({
    agent: path.join(import.meta.dirname, "fake-pure.mjs"),
    settings: { projects: [project], lang: "zh" },
  });
  return { project, git, app };
}

test("in the window: undone changes are not called committed", async () => {
  const { project, app } = await opened();
  try {
    await app.see(".pick", "fake-1");
    await app.type("change one");
    await app.key("Enter");
    await app.see(".ask");
    fs.writeFileSync(path.join(project, "a.txt"), "b\n");
    await app.click(".ask .once");
    await app.see(".end");
    await app.key("D", 2 + 8);
    await app.see(".review .file", "a.txt");
    await app.click(".deal .plain", "全部撤销");
    await app.click(".sure .main", "撤销");
    await app.see(".deal .gone", "已撤销 1 个文件");
    // Once git has answered three times more, it has answered what the window asked before.
    const read = `window.studio.changes(${JSON.stringify(project)})`;
    await app.run(`dispatchEvent(new Event("focus")); ${read}.then(() => ${read}).then(() => ${read}).then(() => 0)`);
    assert.equal(await app.run("document.querySelectorAll('.hinted').length"), 0);
  } finally {
    await app.close();
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("in the window: after the commit, once for a task, and never again when it is not wanted", async () => {
  const { project, git, app } = await opened();
  const start = async (text) => {
    await app.key("n", 2);
    await app.see("h1", "接下来做什么");
    await app.see(".pick", "fake-1");
    await app.type(text);
    await app.key("Enter");
  };
  const say = async (text) => {
    await app.type(text);
    await app.key("Enter");
  };
  try {
    await app.see(".pick", "fake-1");
    // Its change is not committed: nothing. Committed elsewhere, it is seen when the user comes back.
    await start("change one");
    await app.click(".ask .once");
    await app.key("D", 2 + 8);
    await app.click(".review .sub .pick"); // there is a choice once the project before the task is known
    await app.click(".review .entry", "这个任务的改动");
    await app.see(".review .sub .pick", "这个任务的改动");
    await say("change two");
    await app.see(".ask");
    fs.writeFileSync(path.join(project, "a.txt"), "b\n");
    await app.click(".ask .once");
    await app.see(".review .file", "a.txt");
    await app.is("document.querySelectorAll('.hinted').length", 0);
    git("commit", "-qam", "b");
    await app.run("dispatchEvent(new Event('focus'))");
    await app.see(".hinted", "改动都已提交");
    // It leaves with the next message, and does not come back.
    await say("fill 90");
    await app.is("document.querySelector('.usage')?.ariaLabel ?? null", "上下文已用 90%");
    await app.see(".prose", "看完了");
    await app.gone(".hinted");
    await app.run("dispatchEvent(new Event('focus'))");
    assert.equal(app.settings().hinted.length, 1);

    // A long conversation leads to a new task.
    await start("fill 80");
    await app.see(".hinted", "这段对话已经很长");
    await app.click(".hinted button", "新任务");
    await app.see("h1", "接下来做什么");
    await app.click("nav .row", "fill 80");
    await app.see(".hinted", "这段对话已经很长");
    assert.equal(app.settings().hinted.length, 2);

    // Closing puts away this one only. The second time it asks, and closing the question keeps them.
    await app.click(".hinted .round");
    await app.gone(".hinted");
    await start("fill 81");
    await app.see(".hinted", "这段对话已经很长");
    await app.click(".hinted .round");
    await app.see(".hinted", "以后不再建议新开任务？");
    await app.click(".hinted .round");
    await app.gone(".hinted");
    assert.deepEqual(app.settings().hints, { tidy: true, long: true });
    for (const n of [82, 83]) {
      await start(`fill ${n}`);
      await app.see(".hinted", "这段对话已经很长");
      await app.click(".hinted .round");
    }
    // "Not again" holds for this kind, in every task.
    await app.click(".hinted button", "不再建议");
    await app.gone(".hinted");
    await app.until("the choice to be kept", () => app.settings().hints.long === false);
    assert.equal(app.settings().hints.tidy, true);
    await start("fill 85");
    await app.is("document.querySelector('.usage')?.ariaLabel ?? null", "上下文已用 85%");
    await app.see(".end");
    await app.run("dispatchEvent(new Event('focus'))");
    await app.gone(".hinted");
    assert.equal(app.settings().hinted.length, 5);
  } finally {
    await app.close();
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
