// The first moment of a task: what is seen until the agent answers, and when it can't be started at all.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const [here, gone] = ["here-", "gone-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
const away = `${gone}away`;
let app;

before(async () => {
  fs.renameSync(gone, away);
  app = await openApp({ agent, settings: { projects: [here, gone], lang: "zh" } });
});
after(async () => {
  await app.close();
  for (const dir of [here, gone, away]) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const mine = (texts) => app.is("[...document.querySelectorAll('.mine')].map(e => e.innerText.trim())", texts);

test("what the user said stands above the line of what goes on, from the first moment", async () => {
  await app.see(".pick", "fake-1");
  await app.run(`{
    top.orders = [];
    new MutationObserver(() => {
      const [now, mine] = [document.querySelector('.now'), document.querySelector('.mine')];
      if (now) top.orders.push(!!mine && !!(mine.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING));
    }).observe(document.body, { childList: true, subtree: true });
  }`);
  await app.type("hello");
  await app.key("Enter");
  await app.click(".ask .once");
  await app.see(".end");
  const orders = await app.run("top.orders");
  assert.ok(orders.length > 0);
  assert.ok(!orders.includes(false));
});

test("a task that is stopped before its process is ready never runs, and can go on", async () => {
  const slow = await openApp({ agent, settings: { projects: [here], lang: "zh" }, env: { FAKE_SLOW: "1500" } });
  try {
    await slow.see("h1", "接下来做什么");
    await slow.type("wait for it");
    await slow.key("Enter");
    await slow.click('.send[aria-label="停止"]');
    await slow.see(".note", "已停止");
    await slow.gone(".now");
    // By now the process answers. Nothing that it did is there.
    await slow.see(".bar .pick", "fake-1");
    await slow.is("document.querySelectorAll('.step, .mine').length", 1);
    await slow.click(".go-on", "继续");
    await slow.see(".now", "npm test");
    await slow.is("[...document.querySelectorAll('.mine')].map(e => e.innerText.trim())", ["wait for it"]);
  } finally {
    await slow.close();
  }
});

test("a task that can't be started says why, and starts with the same message once it can", async () => {
  await app.run(
    `[...document.querySelectorAll('.project')].find(p => p.title === ${JSON.stringify(gone)}).querySelector('[aria-label="新任务"]').click()`,
  );
  await app.see("h1", "接下来做什么");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".note.bad", "找不到项目的文件夹");
  await app.gone(".now");
  await mine(["which one"]);
  await app.click(".remedies button", "重试");
  await app.see(".note.bad", "找不到项目的文件夹");
  await mine(["which one"]);
  fs.renameSync(away, gone);
  await app.click(".remedies button", "重试");
  await app.see(".end");
  await mine(["which one"]);
  await app.gone(".note.bad");
  await app.see(".bar .pick", "fake-1");
});
