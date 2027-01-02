// Messages that wait for the end of the task, as the user chose in the settings.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-queue-"));
let app;
before(async () => {
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", meanwhile: "queue" } });
  await app.see(".pick", "fake-1");
});
after(async () => {
  await app?.close();
  clean(project);
});

const say = async (words) => {
  await app.type(words);
  await app.key("Enter");
};
/** What the user said, in its order, without what still waits. */
const said = "[...document.querySelectorAll('.talk .mine:not(.waiting)')].map((e) => e.innerText).join('|')";
const waits = "[...document.querySelectorAll('.talk .mine.waiting')].map((e) => e.innerText).join('|')";

test("what is said while a task runs goes out when it is over, one after the other", async () => {
  await say("meanwhile half");
  await app.see(".came", "我先看一下。");
  await say("which one");
  await say("which two");
  await app.is(waits, "which one|which two");
  // The agent answers such a question at once when it hears of it.
  assert.equal(await app.run(said), "meanwhile half");
  assert.equal(await app.run("document.querySelector('.talk').innerText.includes('fake-1')"), false);
  fs.writeFileSync(path.join(project, "come.txt"), "");
  await app.is(said, "meanwhile half|which one|which two");
  await app.is(waits, "");
  await app.is("[...document.querySelectorAll('.talk .prose')].filter((e) => e.innerText.includes('fake-1')).length", 2);
});

test("once the task only waits for a command, what was kept goes into it, and a message after that too", async () => {
  fs.rmSync(path.join(project, "come.txt"), { force: true });
  await app.key("n", 2);
  await app.gone(".talk");
  await say("beside first 运行测试");
  await app.see(".now");
  await say("held one");
  await say("held two");
  await app.is(waits, "held one|held two");
  const sent = "document.querySelector('.awaits')?.title";
  await app.is(sent, "这个任务结束后会自动送达。点击可停止任务并立即处理");
  fs.writeFileSync(path.join(project, "come.txt"), "");
  await app.see(".now", "等 1 个后台命令结束");
  await app.is(sent, "当前步骤结束后会自动送达。点击可停止这一步并立即处理");
  await say("which four");
  await app.see(".prose", "fake-1");
  await app.is(said, "beside first 运行测试|which four");
  fs.writeFileSync(path.join(project, "end"), "");
  await app.gone(".now");
  fs.rmSync(path.join(project, "end"));
});

test("after a stop it stays until the user sends it", async () => {
  await app.key("n", 2);
  await app.gone(".talk");
  await say("wait for me");
  await app.see(".now");
  await say("which three");
  await app.is(waits, "which three");
  await app.key("Escape");
  await app.gone(".now");
  await app.is(waits, "which three");
  await app.click(".awaits", "立即发送");
  await app.see(".prose", "fake-1");
  await app.is(waits, "");
});
