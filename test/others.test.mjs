// The agents of other makers in the settings: found or not, how they stand, their own sign-in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { maker } from "./other-makers.mjs";
import { app, openShared, project } from "./shared.mjs";

openShared({
  env: {
    FAKE_ACP_HOME: project,
    PURE_STUDIO_MAKERS: JSON.stringify([
      maker("one", "One"),
      maker("two", "Two", "unsigned"),
      maker("three", "Three", "", { program: { name: "surely-not-there" } }),
      maker("four", "Four", "", { signIn: { method: "gone" }, status: { args: ["-e", "process.exit(7)"] } }),
    ]),
  },
});

const rows = `[...document.querySelectorAll(".other")].map(r => [...r.querySelectorAll(".said > *, .hint, .plain, .trouble")].map(e => e.textContent).join("|"))`;

test("each says whether it is there, its version, and whether somebody is signed in", async () => {
  await app.key(",", 2);
  await app.click(".settings-nav button, nav button", "Agents");
  await app.see("h2", "其他 agent");
  await app.is(rows, [
    "One|1.2.3|已登录|新任务|退出登录",
    "Two|1.2.3|未登录|登录",
    "Three|未安装|安装说明",
    "Four|1.2.3|不清楚是否已登录|登录",
  ]);
  assert.doesNotMatch(await app.run("document.body.innerText"), /somebody@example\.com/);
});

test("the sign-in is its maker's, and what comes of it is shown", async () => {
  await app.click('[aria-label="Two 登录"]');
  await app.is(`${rows}[1]`, "Two|1.2.3|已登录|新任务|退出登录");
});

test("signing out is asked about, and one can sign in again after it", async () => {
  await app.click('[aria-label="Two 退出登录"]');
  await app.see("dialog.sure h2", "退出 Two 的登录？");
  await app.click("dialog.sure button", "取消");
  await app.gone("dialog.sure");
  await app.is(`${rows}[1]`, "Two|1.2.3|已登录|新任务|退出登录");
  await app.click('[aria-label="Two 退出登录"]');
  await app.click("dialog.sure .main", "退出登录");
  await app.is(`${rows}[1]`, "Two|1.2.3|未登录|登录");
  await app.click('[aria-label="Two 登录"]');
  await app.is(`${rows}[1]`, "Two|1.2.3|已登录|新任务|退出登录");
});

test("one that did not work says why, and can be tried again", async () => {
  await app.click('[aria-label="Four 登录"]');
  await app.is(`${rows}[3]`, "Four|1.2.3|不清楚是否已登录|登录|its way to sign in has changed");
});

test("they are found by the search of the settings", async () => {
  await app.run(`document.querySelector("[type=search]").focus()`);
  await app.call("Input.insertText", { text: "codex" });
  await app.see("button", "其他 agent");
});

test("a task for one of them begins at its row", async () => {
  await app.key("Escape");
  await app.key("Escape");
  await app.key(",", 2);
  await app.click(".settings-nav button, nav button", "Agents");
  await app.click('[aria-label="One 新任务"]');
  await app.see("h1", "接下来做什么");
  await app.see(".gives", "One");
});
