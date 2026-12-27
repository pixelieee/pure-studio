// The conversation of one worker in the place of the task's: opened from the sidebar, written to, and left again.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

/** What is on screen of the conversation, not the one that is kept behind it. */
const talk = "[...document.querySelectorAll('.talk')].find(e => e.offsetParent)";
const said = `${talk}?.innerText ?? ""`;
const reads = (words) => app.until(`the conversation says ${words}`, async () => (await app.run(said)).includes(words));
const rows = "[...document.querySelectorAll('.row[aria-current=true] .cut:first-child')].map(e => e.textContent)";
const send = async (words) => {
  await app.run("document.querySelector('#message').focus()");
  await app.call("Input.insertText", { text: words });
  await app.key("Enter");
};

test("a click on a worker in the sidebar shows its whole conversation: what it was told, its steps, its report", async () => {
  await app.key("n", 2);
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.see(".swarm");
  await app.type("swarm it");
  await app.key("Enter");
  await app.see(".ask");
  // Scrolled up in the task, to come back to. The window is low, so that there is something to scroll.
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1200, height: 360, deviceScaleFactor: 1, mobile: false });
  await app.is(`(b => b.scrollTop > 7 && b.scrollHeight - b.scrollTop - b.clientHeight < 2)(${talk})`, true);
  await app.run(`${talk}.scrollTop = 7`);
  await app.see(".newest");
  await app.click(".mates .row", "parser");
  await reads("你是重构小队的成员之一");
  await reads("原来的 12 个测试全部通过");
  await app.see("header", "swarm it/parser");
  await app.is(rows, ["parser"]);
  // Its report is over: no box that would send into nothing, and no question of another worker.
  await app.gone("#message");
  await app.gone(".ask");
  await app.see(".leave", "回到任务");
});

test("a worker that works is written to and stopped alone, and says what it does as it does it", async () => {
  await app.click(".mates .row", "review");
  await reads("看 parser 的改动有没有改变行为");
  await app.see("header", "swarm it/review");
  await send("只看 parser.ts");
  await reads("只看 parser.ts");
  await reads("好，照这个做。");
  await app.is("document.querySelector('#message').value", "");
  await send("too late");
  await app.see(".trouble", "review is not working");
  await app.is("document.querySelector('#message').value", "too late");
  // What is being written to one worker is not carried to another.
  await app.click(".mates .row", "test-fixes");
  await app.is("document.querySelector('#message').value", "");
  await app.click(".mates .row", "review");
  await app.is("document.querySelector('#message').value", "too late");
  await app.run("document.querySelector('#message').select()");
  await app.run("document.execCommand('delete')");
  await app.click('.send[aria-label="停止这个 agent"]');
  await app.see(".leave");
  await reads("已停止");
  await app.is('[...document.querySelectorAll(".mates .sign")].map(e => e.getAttribute("aria-label")).join()', "完成,失败,待确认,已停止");
});

test("the question of a worker can be answered in its conversation", async () => {
  await app.click(".mates .row", "test-fixes");
  await app.see(".ask", "node --test test/config.test.mjs");
  await app.click(".ask .once");
  await app.gone(".ask");
  await reads("修好了，跑了三遍都通过");
  await app.see(".leave");
});

test("back leads to the task, at the place it was scrolled to, and forward to the worker", async () => {
  await app.click("header .title", "swarm it");
  await reads("解析和测试改好了");
  await app.is(`${talk}.scrollTop`, 7);
  await app.is(rows, ["swarm it"]);
  await app.see("#message");
  await app.key("ArrowLeft", 1);
  await app.see("header", "swarm it/test-fixes");
  await app.key("ArrowRight", 1);
  await app.see(".title", "swarm it");
  await app.gone(".leave");
  await app.see(".team button", "docs");
  // In a window this low the button that leads to the end lies on the row: it is scrolled out from under that.
  await app.run(
    "[...document.querySelectorAll('.team button')].find(b => b.textContent.includes('docs')).scrollIntoView({ block: 'start' })",
  );
  await app.click(".team button", "docs");
  await reads("模型服务繁忙");
  await app.see(".known", "已告诉主 agent");
  await app.click(".leave");
  await app.see("#message");
  await app.click(".team button", "parser");
  await app.see("header", "swarm it/parser");
  // The row of the task leads back too.
  await app.run("[...document.querySelectorAll('.row')].find(r => r.innerText.startsWith('swarm it')).click()");
  await app.see("#message");
});

test("the swarm view leads to a worker and back by its nodes", async () => {
  await app.click("header .aside");
  await app.click(".node", "review");
  await app.see("header", "swarm it/review");
  await app.see('.node[aria-pressed="true"]', "review");
  await app.click(".node", "主 agent");
  await app.gone(".leave");
  await app.click(".node", "docs");
  await app.see("header", "swarm it/docs");
  await app.click(".node", "主 agent");
  await app.click("header .aside");
});

test("Esc in the conversation of a worker does not stop the task, and another task comes without it", async () => {
  await start("swarm it");
  await app.see(".ask");
  await app.click(".mates .row", "parser");
  await app.see(".leave");
  await app.key("Escape");
  await app.click(".leave");
  await app.see(".now, .ask");
  await app.click(".ask .once");
  await app.see(".end");
  await app.click(".team button", "review");
  await app.see(".leave");
  await start("which now");
  await app.see(".end");
  await app.see("#message");
  await app.gone(".leave");
});

test("where the pane covers the conversation, it makes room for the worker that is opened from it", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
  await start("swarm it");
  await app.see(".ask");
  await app.click("header .aside");
  await app.click(".node", "parser");
  await app.gone(".graph");
  await reads("原来的 12 个测试全部通过");
  await app.click(".leave");
  await app.click(".ask .once");
  await app.see(".end");
});
