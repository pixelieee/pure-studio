// A saved conversation opens with the process that waits for the next task: nobody waits for one to start.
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
