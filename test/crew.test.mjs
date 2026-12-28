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
  await app.see(".team .all .far", "已完成 1/4");
  await app.click(".team .all .plain", "查看 Swarm");
  await app.see(".node.is-failed", "模型服务繁忙");
  await app.see(".node.is-waiting", "等待你确认");
  await app.see(".node", "review");
  // Beside the pane that says it all, they are one line in the conversation.
  await app.see(".team .all .far", "已完成 1/4");
  await app.gone(".team b");
  await app.is('document.querySelectorAll(".graph .node").length', 5);
  await app.is('!!document.querySelector(".replay, .again")', false);
});

test("the goal, how far it is, and each worker's own part without what all were told", async () => {
  await app.see(".goal", "swarm it");
  await app.see(".far", "已完成 1/4 · 1 个等待确认 · 1 个失败 · 已用".replaceAll(" · ", ""));
  assert.deepEqual(await app.run('[...document.querySelectorAll(".lane .part")].map(e => e.textContent)'), [
    "把 src/parser.ts 里的读取和检查拆成两个函数，行为不能变。",
    "更新 docs/config.md，写清楚配置文件坏了会怎样。",
    "修好 config.test.mjs 里不稳定的测试，跑三遍确认。",
    "看 parser 的改动有没有改变行为，只看不改。",
  ]);
  // In its drop the water stands as high as the work is far.
  await app.see(".lead b", "1/4");
  await app.is("document.querySelector('.lead').style.getPropertyValue('--full')", "0.25");
  await app.see(".node.is-done .now-at", "17 秒");
  await app.is('[...document.querySelectorAll(".holds")].map(e => e.getAttribute("aria-label")).join()', "完成,失败,待确认,运行中");
});

test("the messages: the latest on top, an instruction as its part, all of it on a click, and no code cut in two", async () => {
  await app.click(".lists button", "消息");
  await app.is('document.querySelectorAll(".message").length', 7);
  await app.see(".message:has(.bad)", "模型服务繁忙");
  await app.is('document.querySelectorAll(".message .code").length', 0);
  await app.run('[...document.querySelectorAll(".message")].at(-1).querySelector("button.more").click()');
  await app.see(".message .code", "node --test test/parser.test.mjs");
  await app.see(".message", "你是重构小队的成员之一");
  await app.is("document.querySelector('.graph').offsetHeight > 0", true);
});

test("the files that the workers changed, with who changed them; a click opens one", async () => {
  await app.click(".lists button", "文件");
  await app.is(
    '[...document.querySelectorAll(".wrote .row")].map(e => e.title + ":" + e.querySelector(".who-did").title).join()',
    "src/parser.ts:parser,test/config.test.mjs:test-fixes",
  );
  await app.click(".wrote .row", "parser.ts");
  await app.see(".tab", "parser.ts");
  await app.tab("Swarm");
  await app.click(".lists button", "成员");
  await app.is('document.querySelectorAll(".lane .time-of i").length', 4);
});

test("the members and the messages each stay where they were scrolled to", async () => {
  const [map, people] = ["document.querySelector('.map')", "document.querySelector('.people')"];
  const to = async (list, px) => {
    await app.run(`${list}.scrollTop = ${px}`);
    // It is kept as the scrolling is told, which is with the next frame.
    await app.run("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
  };
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1200, height: 560, deviceScaleFactor: 1, mobile: false });
  try {
    await to(map, 30);
    await app.click(".lists button", "消息");
    await app.is(`${people}.scrollTop`, 0);
    await to(people, 80);
    await app.click(".lists button", "成员");
    await app.is(`${map}.scrollTop`, 30);
    await app.click(".lists button", "消息");
    await app.is(`${people}.scrollTop`, 80);
    // The same when the pane was closed meanwhile.
    await app.click("header .aside");
    await app.gone(".crew");
    await app.click("header .aside");
    await app.is(`${people}.scrollTop`, 80);
    await app.is(`${map}.scrollTop`, 30);
  } finally {
    await app.click(".lists button", "成员");
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

test("with all the room the lists stand beside the drawing", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await app.click(".widen");
  await app.see(".node.is-failed .now-at", "模型服务繁忙");
  await app.see(".node.is-waiting .now-at", "等待你确认");
  await app.is('document.querySelectorAll(".lane time").length', 4);
  await app.is(
    "document.querySelector('.map').getBoundingClientRect().right <= document.querySelector('.lanes').getBoundingClientRect().left + 1",
    true,
  );
  await app.click(".widen");
  await app.see(".lists button", "成员");
  await app.call("Emulation.clearDeviceMetricsOverride");
});

test("in a narrow window the pane leaves what waits for the user in view", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
  await app.see("main.narrow");
  const free =
    "document.querySelector('.ask').getBoundingClientRect().top - document.querySelector('.review').getBoundingClientRect().bottom >= -1";
  await app.is(free, true);
  await app.is("document.querySelector('.graph').getBoundingClientRect().height > 0", true);
  await app.is("document.querySelector('.say').getBoundingClientRect().bottom <= innerHeight", true);
  await app.call("Emulation.clearDeviceMetricsOverride");
  await app.gone("main.narrow");
});

test("the replay ends as the swarm did: the failure stays one", async () => {
  await app.click(".ask .once");
  await app.see(".far", "用时");
  await app.gone(".mates .spin");
  await app.click(".again");
  const go = (to) =>
    app.run(`(() => {
      const r = document.querySelector(".replay input");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(r, ${to});
      r.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
  await app.click(".replay button");
  await go("0");
  await app.see(".node.is-working", "parser");
  await app.see(".people", "");
  await app.click(".lists button", "成员");
  // The time of a card is that of the moment looked back at.
  await app.is("document.querySelector('.lane time').textContent", "1 秒");
  // Those still to come are within the main agent until it sends them.
  await app.is('document.querySelectorAll(".node").length', 5);
  await app.is('document.querySelectorAll(".node.is-within").length', 3);
  await go("r.max");
  await app.see(".node.is-failed", "docs");
  await app.is('document.querySelectorAll(".node.is-done").length', 3);
  await app.tab("改动");
  await app.see(".files");
  await app.gone(".sheet:not([hidden]) .graph");
  await app.tab("Swarm");
  await app.see(".sheet:not([hidden]) .node.is-failed", "docs");
  await app.click("header .aside");
  await app.gone(".review");
});

test("a message that the stopped task never got says so, for good", async () => {
  await start("wait for the words");
  await app.see(".now", "npm test");
  await app.type("late: 再写一个命令行版本");
  await app.key("Enter");
  await app.see(".at-once", "我会接着写");
  await app.see(".missed", "任务已停止，这条未执行");
  await app.type("which now");
  await app.key("Enter");
  await app.see(".item:last-child .end");
  await app.is("document.querySelectorAll('.missed').length", 1);
  assert.deepEqual(await app.run("[...document.querySelectorAll('.mine')].map(e => e.textContent)"), [
    "wait for the words",
    "late: 再写一个命令行版本",
    "which now",
  ]);
});
