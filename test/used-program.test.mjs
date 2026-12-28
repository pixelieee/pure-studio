// An agent uses a desktop program, in the real window: what the user is asked, what they see of it, and how it ends.
// The library that would touch programs is a stand-in.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

const did = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "did-")), "did");
after(() => fs.rmSync(path.dirname(did), { recursive: true, force: true }));
openShared({
  env: {
    PURE_STUDIO_COMPUTER: path.join(import.meta.dirname, "fake-computer"),
    FAKE_DID: did,
    SystemRoot: "C:\\Windows",
    ProgramFiles: "C:\\Program Files",
  },
});
beforeEach(() => fs.rmSync(did, { force: true }));
const done = () => (fs.existsSync(did) ? fs.readFileSync(did, "utf8").trim().split("\n") : []);

const NOTEPAD = ["computer_open", { program: "C:\\Windows\\System32\\notepad.exe" }];
const MAIL = ["computer_open", { program: "D:\\Tools\\mail.exe" }];
const LATER = ["computer_open", { program: "D:\\Tools\\later.exe" }];
const look = (window) => ["computer_look", { window }];
const act = (...steps) => ["computer_act", { steps: steps.map(([verb, element, value]) => ({ do: verb, element, value })) }];
/** `goes`: the turn is left open after the calls. */
const work = (calls, goes = false) => start(`programs${goes ? "…" : ""} ${JSON.stringify(calls)}`);
const steps = "[...document.querySelectorAll('.run .step, .column .step')].map(e => e.innerText.replace(/\\s+/g, ' ').trim())";

test("a program is asked about once, and its steps are named by it when the turn is over", async () => {
  await work([NOTEPAD, look("w1"), act(["set", "e1", "牛奶"], ["press", "e2"]), look("w1")]);
  await app.see(".ask h2", "允许在这个任务里使用记事本吗？");
  assert.equal(await app.run("document.querySelectorAll('.ask .rest, .ask .why, .ask .split .menu').length"), 0, "nothing else to say");
  await app.click(".ask .once", "允许");
  await app.see(".end");
  assert.deepEqual(done(), ['set "牛奶" on document "文本编辑器"', 'press button "保存"']);
  await app.gone(".program");
  await app.click(".run > .step");
  await app.is(steps, ["使用 记事本", "打开 记事本", "读取 记事本", "在记事本里填入 “牛奶”，点击 “保存”", "读取 记事本"]);
});

test("while it works its window is shown with the agent's pointer, and a stop ends it at once", async () => {
  await work([NOTEPAD, look("w1"), act(["press", "e3"], ["press", "e2"])], true);
  await app.click(".ask .once");
  await app.see(".now", "在记事本里点击");
  await app.see(".program .hold", "记事本");
  await app.is(
    "(({ left, top }) => [parseFloat(left), Math.round(parseFloat(top))])(document.querySelector('.program .point').style)",
    [93.75, 5],
  );
  await app.is("document.querySelector('.program .sight img').naturalWidth", 1);
  await app.click(".program .sight");
  await app.is("!!document.querySelector('.program dialog[open] img')", true);
  await app.click(".program dialog[open] [aria-label^='关闭']");
  await app.click(".program .hold button", "显示窗口");
  await app.until("the window is brought to the front", () => done().includes("show w1"));
  await app.click(".program .hold button", "停止");
  await app.gone(".program");
  await app.see(".column", "已停止");
  assert.deepEqual(done(), ["show w1"], "nothing was done after it");
});

test("a step that can't be undone is asked about with who gets it and what, and a no is told to the agent", async () => {
  await work([MAIL, look("w2"), act(["press", "e12"])]);
  await app.see(".ask h2", "允许在这个任务里使用Courier吗？");
  await app.see(".ask .rest", "D:\\Tools\\mail.exe");
  await app.click(".ask .once");
  await app.see(".ask h2", "允许在Courier里点击“Send”吗？");
  await app.is("[...document.querySelectorAll('.ask .rest div')].map(e => [...e.children].map(c => c.textContent))", [
    ["窗口", "新邮件"],
    ["收件人", "ada@example.org"],
    ["Message", "三点见"],
  ]);
  await app.click(".ask .no");
  await app.call("Input.insertText", { text: "明天再发" });
  await app.key("Enter");
  await app.see(".end");
  assert.deepEqual(done(), []);
  await app.click(".run > .step");
  await app.click(".run .step", "Send");
  await app.see(".run .output", "The user said: 明天再发");
  assert.equal(await app.run("document.querySelector('.run > .step').innerText.replace(/\\s+/g, ' ').trim()"), "使用 Courier · 拒绝 1 次");
  assert.equal(await app.run("[...document.querySelectorAll('.run .step')].at(-1).innerText.includes('已拒绝')"), true);
});

test("no pointer is shown in a window that has another shape since then", async () => {
  await work([MAIL, look("w2"), act(["set", "e11", "Bo"])], true);
  await app.click(".ask .once");
  await app.see(".program .sight");
  await app.until("the step is over", () => done().length === 1);
  await app.see(".now", "思考中");
  assert.equal(await app.run("document.querySelectorAll('.point').length"), 0);
  await app.click(".program .hold button", "停止");
  await app.gone(".program");
});

test("a window that gives no picture is shown by its name alone, not by the picture of the one before", async () => {
  await work([NOTEPAD, look("w1"), LATER, look("w6")], true);
  await app.click(".ask .once");
  await app.see(".ask h2", "允许在这个任务里查看Later的窗口吗？");
  await app.see(".program .sight");
  await app.click(".ask .once");
  await app.see(".program .hold", "Later");
  await app.gone(".program .sight");
  await app.click(".program .hold button", "停止");
  await app.gone(".program");
});

test("a window that the system does not let come up is told on the button, for a moment", async () => {
  await work([MAIL, look("w2")], true);
  await app.click(".ask .once");
  await app.click(".program .hold button", "显示窗口");
  await app.see(".program .hold button", "没能显示");
  await app.see(".program .hold button", "显示窗口");
  await app.click(".program .hold button", "停止");
  await app.gone(".program");
});

test("a question about a program goes with the turn that asked it", async () => {
  await work([NOTEPAD], true);
  await app.see(".ask");
  await app.click('.send[aria-label="停止"]');
  await app.see(".column", "已停止");
  await app.gone(".ask");
});
