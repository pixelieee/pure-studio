// The workers of a swarm in the window.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

test("the workers of a swarm: who waits and who failed is seen, and nothing hides the picture", async () => {
  await start("swarm it");
  await app.see(".mates .row", "parser");
  await app.is('[...document.querySelectorAll(".mates .sign")].map(e => e.getAttribute("aria-label")).join()', "完成,失败了,待确认");
  await app.is('document.querySelectorAll(".mates .spin").length', 1);
  // The same in the conversation, where a row opens the worker beside it.
  await app.is('[...document.querySelectorAll(".team b")].map(e => e.textContent).join()', "parser,docs,test-fixes,review");
  await app.see(".team .is-waiting", "等待你确认");
  await app.click(".team button", "docs");
  await app.see(".member.is-failed[aria-pressed=true]", "503");
  await app.see(".node", "review");
  await app.is('document.querySelectorAll(".graph .node").length', 5);
  await app.click(".node", "test-fixes");
  await app.see(".member.is-waiting[aria-pressed=true]", "等待你确认");
  await app.is('document.querySelectorAll(".graph .node").length', 5);
  await app.is('!!document.querySelector(".replay, .again")', false);
});

test("the goal, how far it is, and each worker's own part without what all were told", async () => {
  await app.see(".goal", "swarm it");
  await app.see(".far", "已完成 1/4 · 1 个等待确认 · 1 个失败 · 已用".replaceAll(" · ", ""));
  assert.deepEqual(await app.run('[...document.querySelectorAll(".part")].map(e => e.textContent)'), [
    "把 src/parser.ts 里的读取和检查拆成两个函数，行为不能变。",
    "更新 docs/config.md，写清楚配置文件坏了会怎样。",
    "修好 config.test.mjs 里不稳定的测试，跑三遍确认。",
    "看 parser 的改动有没有改变行为，只看不改。",
  ]);
  await app.see(".member.is-done .now-at", "拆好了：readConfig 只读文件");
});

test("the messages: the latest on top, an instruction as its part, all of it on a click, and no code cut in two", async () => {
  await app.click(".lists button", "消息");
  await app.is('document.querySelectorAll(".message").length', 7);
  await app.see(".message:has(.bad)", "503");
  await app.is('document.querySelectorAll(".message .code").length', 0);
  await app.run('[...document.querySelectorAll(".message")].at(-1).querySelector("button.more").click()');
  await app.see(".message .code", "node --test test/parser.test.mjs");
  await app.see(".message", "你是重构小队的成员之一");
  await app.click(".lists button", "成员");
  await app.see(".member", "parser");
});

test("in a narrow window the pane leaves what waits for the user in view", async () => {
  // The page takes a new size in with its next frame.
  const shown = (...on) =>
    app.until(`${on} of ask, graph and message box in view`, () =>
      app.run(`[".ask", ".graph", ".say"].map(s => document.querySelector(s).getBoundingClientRect().height > 0).join() === "${on}"`),
    );
  await app.call("Emulation.setDeviceMetricsOverride", { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
  await shown(true, true, false);
  await app.call("Emulation.clearDeviceMetricsOverride");
  await shown(true, true, true);
});

test("the replay ends as the swarm did: the failure stays one", async () => {
  await app.click(".ask .once");
  await app.see(".far", "用时");
  await app.gone(".mates .spin");
  await app.click(".again");
  // It goes through the messages, so these are what the list shows.
  await app.see('.lists [aria-pressed="true"]', "消息");
  const go = (to) =>
    app.run(`(() => {
      const r = document.querySelector(".replay input");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(r, ${to});
      r.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
  await go("0");
  await app.see(".node.is-working", "parser");
  // Those still to come have their place already.
  await app.is('document.querySelectorAll(".node").length', 5);
  await app.is('document.querySelectorAll(".node.is-coming").length', 3);
  await go("r.max");
  await app.see(".node.is-failed", "docs");
  await app.is('document.querySelectorAll(".node.is-done").length', 3);
  await app.click(".tabs button", "改动");
  await app.see(".files");
  await app.gone(".graph");
  await app.click(".tabs button", "协作");
  await app.see(".node.is-failed", "docs");
  await app.click("header .changes");
  await app.gone(".review");
});

test("the user steps in with one worker: a message to it, what went wrong, and its end", async () => {
  await app.key("n", 2);
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "协作");
  await app.see(".swarm");
  await app.type("swarm it");
  await app.key("Enter");
  await app.click(".mates .row", "parser");
  await app.see(".member.is-done[aria-pressed=true]", "parser");
  await app.is("document.querySelectorAll('.tell, .halt').length", 0);
  await app.click(".node", "review");
  await app.see(".node.is-working .spin");
  await app.see(".close-up .halt");
  const tell = async (text) => {
    await app.run("document.querySelector('.tell input').focus()");
    await app.call("Input.insertText", { text });
    await app.key("Enter");
  };
  await tell("只看 parser.ts");
  await app.click(".lists button", "消息");
  await app.see(".message", "你→ review");
  await app.see(".message", "只看 parser.ts");
  await app.click(".lists button", "成员");
  await app.is("document.querySelector('.tell input').value", "");
  await tell("too late");
  await app.see(".close-up .bad", "review is not working");
  await app.is("document.querySelector('.tell input').value", "too late");
  await app.key("Escape");
  await app.see(".member.is-working[aria-pressed=true]");
  await app.click(".halt");
  await app.see(".member.is-stopped[aria-pressed=true]", "已停止");
  await app.gone(".halt");
  await app.click("header .changes");
  await app.click(".send");
  await app.see(".note", "已停止");
});

test("a message that the stopped task never got says so, for good", async () => {
  await start("wait for the words");
  await app.see(".now", "npm test");
  await app.type("late: 再写一个命令行版本");
  await app.key("Enter");
  await app.see(".reply", "我会接着写");
  await app.see(".missed", "任务已停止，这条未执行");
  await app.type("which now");
  await app.key("Enter");
  await app.see(".end");
  await app.is("document.querySelectorAll('.missed').length", 1);
  assert.deepEqual(await app.run("[...document.querySelectorAll('.mine')].map(e => e.textContent)"), [
    "wait for the words",
    "late: 再写一个命令行版本",
    "which now",
  ]);
});
