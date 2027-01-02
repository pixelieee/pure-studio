// Commands that the agent has in the background: where the window shows them, what they print, and how one is stopped.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { told } from "../src/ui/talk/labels/tool-label.ts";
import { shellResult } from "../src/ui/talk/steps/shell-result.ts";
import { apply, EMPTY } from "../src/ui/talk/thread.ts";
import { tally } from "../src/ui/words.ts";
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

test("one that runs for a while can go on in the background, and the task goes on", async () => {
  await start("go on, wait");
  await app.see(".now", "npm test");
  assert.equal(await app.run("!!document.querySelector('.now-and .look')"), false, "not at once");
  await app.click(".now-and .look", "转到后台");
  await app.see(".step .fate", "后台运行中");
  await app.see(".now", "等 1 个后台命令结束");
  await app.gone(".now-and .look");
  fs.writeFileSync(there("end"), "");
  await app.see(".end");
  fs.rmSync(there("end"));
});

test("a service outlasts its task; the overview has it, a click shows what it prints, and it can be stopped there", async () => {
  await start("beside serve 启动开发服务，并把名字写得比这一行能放下的长很多");
  await app.see(".end");
  await app.click("header .glance");
  await app.see(`${card} h2`, "后台");
  // A long name gives way, not the time.
  const time = `document.querySelector('${card} .fact:has(.halts) .its-note')`;
  await app.is(`${time}.clientWidth > 15 && ${time}.scrollWidth <= ${time}.clientWidth`, true);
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
  await app.gone(".now");
  // The button that stops ends it too. Before the message has gone out it would only take that back.
  await app.type("go on, wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.click("button[aria-label='停止']");
  await app.see(".step .fate", "已停止");
});

test("a message that the task answers itself stands there as sent until the task has it", async () => {
  await start("go on, wait");
  await app.see(".now", "npm test");
  await app.type("its own answer");
  await app.key("Enter");
  await app.see(".mine.waiting", "its own answer");
  await app.click("button[aria-label='停止']");
  await app.gone(".now");
  await app.see(".mine", "its own answer");
});

test("what is sent at once stops the message before it, also when that one is only on its way", async () => {
  await start("which now");
  await app.see(".end");
  for (const n of [1, 2, 3]) {
    await app.type("go on, wait");
    await app.key("Enter");
    await app.type(`held which ${n}`);
    await app.key("Enter");
    await app.click(".awaits", "立即发送");
    await app.is("document.querySelectorAll('.talk .prose').length", n + 1);
    await app.gone(".now");
  }
});

test("the output of a command is read by its task and its name only", async () => {
  const why = (task, id) =>
    app.run(`window.studio.commandOutput(${JSON.stringify(task)}, ${JSON.stringify(id)}).then(() => "read", e => e.message)`);
  assert.match(await why("t1", "../x"), /no such output/);
  assert.match(await why("nobody", "sh-1aaa"), /no such output/);
});

test("a look at one, and its stop, say which command that is; where it is not known there is no name of a tool", () => {
  const ev = (event) => ({ kind: "event", agent: "agent", time: 1, event });
  const call = (id, name, input) => ev({ type: "tool_call", id, name, input });
  const t = apply(EMPTY, [
    ev({ type: "user", content: "go" }),
    call("1", "shell", { command: "npm test", description: "运行测试", background: true }),
    ev({ type: "tool_result", id: "1", name: "shell", output: "Running in the background as sh-7k2m. You get a notice.", isError: false }),
    call("2", "shell_output", { id: "sh-7k2m", wait_seconds: 120 }),
    call("3", "shell_stop", { id: "sh-7k2m" }),
    call("4", "shell_output", { id: "sh-gone" }),
  ]);
  const { steps } = t.items.at(-1);
  assert.deepEqual(
    steps.map((s) =>
      told(s, (w) => w)
        .join(" ")
        .trim(),
    ),
    ["运行测试", "查看后台命令 运行测试", "停止后台命令 运行测试", "查看后台命令"],
  );
  assert.equal(tally(steps.slice(1), "zh"), "查看后台命令 2 次 · 停止 1 条后台命令");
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
