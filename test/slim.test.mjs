// A narrow window: the conversation keeps its room, and the sidebar comes over it when it is called.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

let app;
before(async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-slim-"));
  app = await openApp({ inspect: true, agent: path.resolve("test/fake-pure.mjs"), settings: { projects: [project], lang: "zh" } });
  await app.see("nav", "新任务");
});
after(() => app.close());

const size = (width) => app.call("Emulation.setDeviceMetricsOverride", { width, height: 700, deviceScaleFactor: 1, mobile: false });
const page = "document.querySelector('main').getBoundingClientRect().width";

test("the sidebar goes when there is no room for both, and is back with the room; the user's choice stays", async () => {
  await size(1000);
  await app.is("!!document.querySelector('.body nav')", true);
  await size(560);
  await app.gone(".body nav");
  await app.is(page, 560 - 16);
  assert.equal(app.settings().sideOpen ?? true, true);
  await size(1000);
  await app.see(".body nav", "新任务");
  await app.is(`${page} < 1000 - 200`, true);
});

test("called for, it lies over the conversation, which does not move, until it is done with", async () => {
  await size(560);
  await app.gone(".body nav");
  for (const leave of [
    () => app.key("Escape"),
    () => app.key("b", 2),
    () => app.click(".body nav button", "新任务"),
    () => app.run("document.querySelector('main').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))"),
  ]) {
    await app.key("b", 2);
    await app.see(".body nav", "新任务");
    assert.equal(await app.run(page), 560 - 16);
    await leave();
    await app.gone(".body nav");
  }
  assert.equal(app.settings().sideOpen ?? true, true);
});

test("the narrowest window has everything in it, and the settings show their pages by icons", async () => {
  await size(480);
  await app.gone(".body nav");
  const outside = `[...document.querySelectorAll("header button, .box button, .prefs button")].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width && (r.left < 0 || r.right > innerWidth);
  }).map((e) => e.ariaLabel ?? e.textContent)`;
  assert.deepEqual(await app.run(outside), []);
  await app.key(",", 2);
  await app.is("Math.round(document.querySelector('.prefs nav').getBoundingClientRect().width)", 52);
  await app.is("document.querySelector('.prefs .page').scrollWidth <= document.querySelector('.prefs .page').clientWidth", true);
  assert.deepEqual(await app.run(outside), []);
  await app.key("Escape");
  await app.gone(".prefs");
});

test("the sidebar lies over a web page too, which the system draws above the window, and has the keyboard", async () => {
  await app.key("Escape");
  await size(560);
  await app.key("t", 2);
  await app.is("document.activeElement.className", "address");
  const server = http.createServer((_, a) => a.setHeader("content-type", "text/html").end("<title>Page</title>Hello"));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    await app.call("Input.insertText", { text: `localhost:${server.address().port}/` });
    await app.key("Enter");
    await app.see(".tab", "Page");
    const seen = () =>
      app.main(
        "require('electron').BrowserWindow.getAllWindows()[0].contentView.children.filter((v) => v.webContents?.getURL().startsWith('http://localhost') && v.getVisible()).length",
      );
    await app.until("the page to be seen", async () => (await seen()) === 1);
    await app.key("b", 2);
    await app.see(".body nav", "新任务");
    await app.until("the page to give way", async () => (await seen()) === 0);
    await app.is("!!document.activeElement.closest('nav')", true);
    await app.key("b", 2);
    await app.gone(".body nav");
    await app.until("the page to be back", async () => (await seen()) === 1);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
