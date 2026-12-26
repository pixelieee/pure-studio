// The workers of a swarm in the window.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

test("the workers of a swarm: who waits and who failed is seen, and nothing hides the picture", async () => {
  await start("swarm it");
  await app.see(".mates .row", "parser");
  await app.is('[...document.querySelectorAll(".mates .sign")].map(e => e.getAttribute("aria-label")).join()', "完成,失败,待确认");
  await app.is('document.querySelectorAll(".mates .spin").length', 1);
  // The same in the conversation, where a row opens the worker beside it.
  await app.is('[...document.querySelectorAll(".team b")].map(e => e.textContent).join()', "parser,docs,test-fixes,review");
  await app.see(".team .is-waiting", "等待你确认");
  await app.click(".team button", "docs");
  await app.see(".near.is-failed", "503");
  await app.see(".hand", "review");
  await app.is('document.querySelectorAll(".graph .hand").length', 5);
  await app.click(".hand", "test-fixes");
  await app.see(".near.is-waiting", "等待你确认");
  await app.is('document.querySelectorAll(".graph .hand").length', 5);
  await app.is('!!document.querySelector(".replay")', false);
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
  await app.see(".replay");
  await app.gone(".mates .spin");
  const go = (to) =>
    app.run(`(() => {
      const r = document.querySelector(".replay input");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(r, ${to});
      r.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
  await go("0");
  await app.see(".hand.is-working", "parser");
  await app.is('document.querySelectorAll(".graph .hand").length', 2);
  await go("r.max");
  await app.see(".hand.is-failed", "docs");
  await app.is('document.querySelectorAll(".hand.is-done").length', 3);
  await app.click(".tabs button", "改动");
  await app.see(".files");
  await app.gone(".graph");
  await app.click(".tabs button", "协作");
  await app.see(".hand.is-failed", "docs");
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
  await app.see(".near.is-done", "parser");
  await app.is("document.querySelectorAll('.tell, .halt').length", 0);
  await app.click(".hand", "review");
  await app.see(".hand.is-working .mark.busy");
  await app.see(".near.is-working .halt");
  const tell = async (text) => {
    await app.run("document.querySelector('.tell input').focus()");
    await app.call("Input.insertText", { text });
    await app.key("Enter");
  };
  await tell("只看 parser.ts");
  await app.see(".passed li", "你→ review");
  await app.see(".passed li", "只看 parser.ts");
  await app.is("document.querySelector('.tell input').value", "");
  await tell("too late");
  await app.see(".near .bad", "review is not working");
  await app.is("document.querySelector('.tell input').value", "too late");
  await app.key("Escape");
  await app.see(".near.is-working");
  await app.click(".halt");
  await app.see(".near.is-stopped", "已停止");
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
