// A saved conversation opens with the process that waits for the next task: nobody waits for one to start.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project } from "./shared.mjs";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "hold-"));
const go = path.join(folder, "go");
fs.writeFileSync(go, "");
const there = path.join(folder, "there");
const other = fs.mkdtempSync(path.join(os.tmpdir(), "other-"));
openShared({
  settings: { projects: [project, other], lang: "zh", theme: "dark", mode: "auto" },
  env: { FAKE_HOLD: go, FAKE_THERE: there },
});

test("a saved conversation opens while no new process can answer, and asks as one that is opened does", async () => {
  await app.see(".row", "整理导入顺序");
  await app.see(".pick.gives");
  // From here on a process that is started reads nothing.
  fs.rmSync(go);
  // What an earlier window kept of its times; the first is of a turn that was undone.
  await app.run(`localStorage.setItem("times s1", '[["undone", 1000, 2000], ["整理导入顺序", 1000, 65000, [["src/a.ts", 3, 1]], 2]]')`);
  await app.click(".row", "整理导入顺序");
  await app.see(".mine", "整理导入顺序");
  await app.see('[aria-label="权限模式"]', "手动批准");
  fs.writeFileSync(go, "");
});

test("the next task has a process of its own again", async () => {
  await app.key("n", 2);
  await app.type("which model?");
  await app.key("Enter");
  await app.see(".prose", "fake-1");
});

test("the pointer on a conversation of another project brings the waiting process there", async () => {
  const [x, y] = await app.run(`(() => {
    const row = [...document.querySelectorAll(".row")].find((e) => e.textContent.includes("别处的任务")).getBoundingClientRect();
    return [row.x + 20, row.y + 9];
  })()`);
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 300 });
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await app.until("a process there", () => fs.readFileSync(there, "utf8").includes(path.basename(other)));
});

test("the turns of a saved conversation have their times again", async () => {
  const times = "[...document.querySelectorAll('.end')].map((e) => [...e.querySelectorAll('time, span')].map((s) => s.textContent).join())";
  await app.click(".row", "整理导入顺序");
  await app.see(".mine", "整理导入顺序");
  await app.is(`${times}.length`, 1);
  await app.see(".changed", "3 个文件有改动+3−1");
  await app.see(".changed .touched", "a.ts");
  await app.see(".changed p", "还有 2 个");
  await app.is(`${times}[0].endsWith("用时 1 分 5 秒")`, true);
  await app.type("which one");
  await app.key("Enter");
  await app.is(`${times}.length`, 2);
  await app.is("JSON.parse(localStorage.getItem('times s1')).map((t) => t[0]).join()", "整理导入顺序,which one");
});

test("where nothing was kept the last turn has the time when the conversation was last used", async () => {
  // The conversation that is open keeps its own times; those of another are what the storage has.
  const got = await app.run("Object.keys(localStorage).filter((k) => k.startsWith('times ')).sort().join()");
  assert.ok(got.includes("times s1"), got);
  await app.run("localStorage.removeItem('times s1')");
  await app.call("Page.reload", {});
  await app.gone(".end");
  await app.click(".row", "整理导入顺序");
  await app.see(".end time");
  await app.is("document.querySelector('.end').textContent.includes('用时')", false);
});
