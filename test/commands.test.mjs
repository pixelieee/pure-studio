// Commands that the agent has in the background: where the window shows them, what they print, and how one is stopped.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { shellResult } from "../src/ui/talk/shell-result.ts";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

const card = ".overview:popover-open";
const there = (name) => path.join(project, name);
const print = (text) => fs.appendFileSync(fs.readFileSync(there("prints.txt"), "utf8"), text);

test("one that the task waits for: the line at the end says so, its step shows that it runs, and then how it ended", async () => {
  await start("beside 运行测试");
  await app.see(".now", "等 1 个后台命令结束");
  await app.see(".step .fate", "后台运行中");
  await app.click(".step .over");
  await app.see(".prints pre", "90%");
  // Without its colours, and without what was written over.
  assert.equal(await app.run("document.querySelector('.prints pre').textContent"), "starting sh-1aaa\n90%");
  print("\nok 1\n");
  await app.see(".prints pre", "ok 1");
  fs.writeFileSync(there("end"), "");
  await app.see(".end");
  await app.see(".step .fate.bad", "退出码 3");
  fs.rmSync(there("end"));
});

test("a service outlasts its task; the overview has it, a click shows what it prints, and it can be stopped there", async () => {
  await start("beside serve 启动开发服务");
  await app.see(".end");
  await app.click("header .glance");
  await app.see(`${card} h2`, "后台");
  await app.click(`${card} .fact button`, "serve 启动开发服务");
  await app.see("[role=tab][aria-selected=true]", "serve 启动开发服务");
  await app.see(".command .typed", "npm run dev");
  await app.see(".command .how", "后台运行中");
  print("\nGET /\n");
  await app.see(".command .prints pre", "GET /");
  await app.click(".command .halts");
  await app.see(".command .how", "已停止");
  await app.gone(".command .halts");
  await app.click("header .glance");
  await app.see(`${card} .fact`, "指令文件");
  await app.is(`[...document.querySelectorAll('${card} h2')].some(h => h.textContent === "后台")`, false);
  await app.key("Escape");
});

test("a service goes on while other tasks are used and when a message is sent at once, and the stop button ends it", async () => {
  await start("beside serve 常驻服务");
  await app.see(".end");
  for (const n of [1, 2, 3, 4]) {
    await start(`which ${n}`);
    await app.see(".end");
  }
  await app.click("nav .row", "beside serve 常驻服务");
  await app.see(".step .fate", "后台运行中");
  await app.type("go on, wait");
  await app.key("Enter");
  await app.see(".now");
  await app.type("held which title");
  await app.key("Enter");
  await app.click(".awaits", "立即发送");
  await app.see(".prose", "fake-1");
  await app.see(".step .fate", "后台运行中");
  // The button that stops ends it too.
  await app.type("go on, wait");
  await app.key("Enter");
  await app.click("button[aria-label='停止']");
  await app.see(".step .fate", "已停止");
});

test("the output of a command is read by its task and its name only", async () => {
  const why = (task, id) =>
    app.run(`window.studio.commandOutput(${JSON.stringify(task)}, ${JSON.stringify(id)}).then(() => "read", e => e.message)`);
  assert.match(await why("t1", "../x"), /no such output/);
  assert.match(await why("nobody", "sh-1aaa"), /no such output/);
});

test("what pure tells the model of a command that goes on is read: its name, and what it has printed so far", () => {
  const more = "You get a notice when it ends.\n\nAll of its output: /x/sh-7k2m.txt";
  for (const begins of [
    "Running in the background as sh-7k2m.",
    "Not ended after 30 s: it goes on in the background as sh-7k2m, so there is no need to start it again.",
    "The user moved it to the background after 8 s, where it goes on as sh-7k2m.",
    "The user has written to you, so it goes on in the background as sh-7k2m, after 8 s.",
  ])
    assert.deepEqual(shellResult(`${begins} ${more}\n\nOutput so far:\nok 1\nok 2`), {
      output: "ok 1\nok 2",
      code: null,
      killed: "",
      beside: "sh-7k2m",
    });
  assert.equal(shellResult(`Running in the background as sh-7k2m. ${more}`).output, "");
});
