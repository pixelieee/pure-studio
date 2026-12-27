// Many workers at once: each place says what matters about them, and none of them says all of it twice.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();
const names = "[...document.querySelectorAll('.mates .row:not(.faint) .cut')].map(e => e.textContent).join()";

test("with many workers the sidebar shows those that wait, failed or work, and the others when asked", async () => {
  await start("dozen it");
  await app.see(".ask");
  await app.is(names, "docs,test-fixes,review,providers,sessions,a-very-long-worker-name");
  await app.click(".mates .faint", "再显示 6 个");
  await app.is(`${names}.split(',').length`, 12);
  await app.click(".mates .faint", "收起");
  await app.is(`${names}.split(',').length`, 6);
});

test("a card says what the main agent calls the task; where it gave no name, its part of the work", async () => {
  await app.click("header .aside");
  const part = (name) =>
    `[...document.querySelectorAll('.node')].find(n => n.querySelector('.cut').textContent === "${name}").querySelector('.part').textContent`;
  await app.is(part("parser"), "拆开配置的读取和检查");
  await app.is(part("docs"), "更新 docs/config.md，写清楚配置文件坏了会怎样。");
  await app.click(".lists button", "消息");
  await app.see(".message", "拆开配置的读取和检查");
  await app.click(".lists button", "成员");
  await app.click("header .aside");
  await app.gone(".review");
});

test("beside a long name of a worker the main agent is still named in full", async () => {
  await app.click("header .aside");
  await app.click(".lists button", "消息");
  await app.see(".message", "a-very-long-worker-name");
  await app.is("[...document.querySelectorAll('.message .leads')].every(e => e.scrollWidth <= e.clientWidth && e.offsetWidth > 10)", true);
  await app.click(".lists button", "成员");
  await app.click("header .aside");
  await app.gone(".review");
});

test("in the conversation many workers are one line, with the way to the drawing in sight", async () => {
  await app.see(".team .all .far", "已完成 5/12");
  await app.is("document.querySelectorAll('.team b').length", 0);
  await app.is(
    `(() => {
    const [button, talk] = [".team .plain", ".talk"].map((s) => document.querySelector(s).getBoundingClientRect());
    return button.top >= talk.top && button.bottom <= talk.bottom;
  })()`,
    true,
  );
  await app.click("header .aside");
  await app.is("document.querySelectorAll('.node.card-of').length", 12);
  await app.is("document.querySelectorAll('.team b').length", 0);
  await app.gone(".team .plain");
  await app.click(".team .all button");
  await app.is("document.querySelectorAll('.team b').length", 12);
});

test("with the sidebar closed its button says that another task waits, or has ended", async () => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.gone(".calls .dot");
  await app.key("b", 2);
  await app.see(".calls .dot.due");
  await app.see(".calls [title*='有任务待确认']");
  await app.key("b", 2);
  await app.see("nav .wait", "待确认");
  await app.gone(".calls .dot");
});
