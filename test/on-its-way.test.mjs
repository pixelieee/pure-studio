// What is said while the message before is still on its way to the agent: that one waits until the changes so far are remembered.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-way-"));
let app;
before(async () => {
  app = await openApp({ agent, inspect: true, settings: { projects: [project], lang: "zh" } });
  await app.see(".pick", "fake-1");
  // Remembering takes until the test says so.
  await app.main(`(() => {
    const { ipcMain } = require("electron");
    globalThis.held = [];
    ipcMain.removeHandler("mark");
    ipcMain.handle("mark", () => new Promise((done) => held.push(() => done(""))));
    return "";
  })()`);
});
after(async () => {
  await app?.close();
  clean(project);
});

const say = async (words) => {
  await app.type(words);
  await app.key("Enter");
};
const letGo = async () => {
  await app.until("the remembering", () => app.main("held.length > 0"));
  await app.main("held.splice(0).forEach((done) => done()), ''");
};
/** What the user said and the agent has, in its order. */
const said = "[...document.querySelectorAll('.talk .mine:not(.waiting)')].map((e) => e.innerText).join('|')";

test("the next one comes after it, and is answered", async () => {
  await say("which now");
  await letGo();
  await app.see(".end");
  await say("go on, wait");
  await app.see(".mine.waiting", "go on, wait");
  assert.equal(await app.run("!!document.querySelector('.awaits')"), false, "a turn begins with it: there is nothing to stop for it");
  await say("and the title");
  await app.see(".awaits");
  await letGo();
  await app.is(said, "which now|go on, wait|and the title");
  await app.see(".talk", "还在跑测试");
});

test("what is sent at once then has the turn stopped, and nothing is said twice", async () => {
  await app.click("button[aria-label='停止']");
  await app.gone(".now");
  await say("go on, wait for it");
  await app.see(".mine.waiting", "go on, wait for it");
  await say("held which title");
  await app.click(".awaits", "立即发送");
  await app.gone(".awaits");
  await letGo();
  await letGo(); // that of the second turn
  await app.is("document.querySelectorAll('.talk .prose').length", 3);
  await app.gone(".now");
  assert.equal(await app.run(said), "which now|go on, wait|and the title|go on, wait for it|held which title");
});
