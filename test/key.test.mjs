// The first key, and another one later, in the real window with a stand-in for the agent.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
const keys = path.join(project, "keys");
let app;

before(async () => {
  app = await openApp({ agent, settings: { projects: [], lang: "zh", theme: "dark" }, env: { FAKE_KEYS: keys } });
});
after(async () => {
  await app.close();
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const fill = async (name, text) => {
  await app.see(`input[name=${name}]`);
  await app.run(`document.querySelector("input[name=${name}]").select()`);
  await app.call("Input.insertText", { text });
};
const setups = () =>
  fs
    .readFileSync(keys, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));

test("the button of the first page is in sight without scrolling, also for a service of one's own", async () => {
  await app.see("h1", "欢迎使用 Pure Studio");
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await app.click(".pickone button", "其他兼容接口");
  await app.see("input[name=baseURL]");
  await app.is("document.querySelector('.go').getBoundingClientRect().bottom < innerHeight", true);
  await app.click(".pickone button", "OpenAI");
  await app.see(".field a", "获取密钥");
  await app.call("Emulation.clearDeviceMetricsOverride");
});

test("the first page asks for a key; a refused one says why; then for a folder", async () => {
  await app.see("h1", "欢迎使用 Pure Studio");
  assert.equal(await app.run("document.querySelector('.form .main').disabled"), true);
  assert.equal(await app.run("document.querySelector('input[name=key]').type"), "password");
  await fill("key", "bad");
  await app.click(".form .main");
  await app.see(".form .trouble", "密钥无效，请检查是否复制完整");
  await app.is('document.querySelector("input[name=key]").getAttribute("aria-invalid")', "true");
  await app.is(
    'document.activeElement.name + ":" + (document.activeElement.selectionEnd - document.activeElement.selectionStart)',
    "key:3",
  );
  await app.click(".form .words");
  await app.see(".form .original", "that is no key");
  // Taken, but the service says no when it is asked.
  await fill("key", "refused");
  await app.click(".form .main");
  await app.see(".form .trouble", "密钥无效，请检查是否复制完整");
  await fill("key", "good");
  await app.click(".form .main");
  // Without a folder it is the same page as later on, and the folder is asked for in its place.
  await app.see(".begin .where .pick", "选择文件夹");
  await app.see("nav .row", "设置");
  assert.deepEqual(
    setups().map(({ provider, key, save }) => [provider, key, save]),
    [
      ["openai", "refused", true],
      ["openai", "good", true],
    ],
  );
});

test("a service of one's own: its address, then one of its models", async () => {
  const later = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, env: { FAKE_KEYS: keys } });
  app = await app.close().then(() => later);
  await app.click("nav .row", "设置");
  await app.click("nav .row", "模型服务");
  await app.see(".service", "已设置");
  await app.run(
    "[...document.querySelectorAll('.service')].find(s => s.innerText.includes('其他兼容接口')).querySelector('.plain').click()",
  );
  await fill("name", "mine");
  await fill("baseURL", "http://localhost:1/v1");
  await app.click(".form .main");
  await app.click(".form .entry", "own-1");
  await app.see(".service", "mine");
  await app.gone(".form");
  const [, , first, second] = setups();
  assert.deepEqual([first.provider, first.api, first.baseURL, first.key], ["mine", "chat", "http://localhost:1/v1", undefined]);
  assert.deepEqual([second.provider, second.model], ["mine", "own-1"]);
  assert.doesNotMatch(JSON.stringify(app.settings()), /good/, "the app keeps no key");
});

test("a service is tested, and forgotten with its key after a question", async () => {
  await app.click(".service [aria-label^='mine']");
  await app.click(".menu .entry", "测试");
  await app.see(".service", "已连接 · 42 个模型");
  await app.click(".service [aria-label^='mine']");
  await app.click(".menu .entry", "移除");
  await app.see(".sure", "移除 mine？");
  await app.click(".sure .main", "移除");
  await app.gone(".service", "mine");
  await app.see(".service", "OpenAI");
  // What is still there is said also when the service itself is not in the list any more.
  await app.see("[role=status]", "已移除 mine。");
  await app.see("[role=status]", "环境变量里还有它的密钥，要在那里删：FAKE_KEY");
  await app.see("[role=status]", "没有服务在用的密钥：FAKE_3_KEY");
});

test("a service that could not be saved says so, and shows as the one in use", async () => {
  await app.click(".service .plain", "添加");
  await fill("key", "unsaved");
  await app.click(".form .main");
  await app.see(".form .trouble", "in use, but not saved");
  await app.click("nav .row", "返回");
  await app.see(".pick", "half-way");
});

test("a chosen service that can't be used is no first run: the window stays, says so, and leads to the services", async () => {
  const why = 'the saved provider "corp" can\'t be used: CORP_KEY is not set';
  const own = await openApp({
    agent,
    settings: { projects: [project], lang: "zh", theme: "light" },
    env: { FAKE_PROBLEM: why, FAKE_KEYS: path.join(project, "later") },
  });
  try {
    await own.see(".begin .failure", "选中的模型服务无法使用");
    await own.gone(".welcome");
    await own.see("nav .group", "项目");
    await own.click(".begin .failure .words", "详情");
    await own.see(".begin .original", why);
    await own.is("new Set([...document.querySelectorAll('.unready :is(p, button)')].map((e) => getComputedStyle(e).color)).size", 1);
    await own.see(".bar .pick", "选择模型");
    // What is sent all the same comes back as never taken in.
    await own.type("look around");
    await own.key("Enter");
    await own.see(".view .failure", "选中的模型服务无法使用");
    await own.gone(".waiting");
    await own.click(".view .remedies button", "模型服务");
    await own.click(".service .plain", "添加");
    await own.see("input[name=key]");
    await own.run("document.querySelector('input[name=key]').select()");
    await own.call("Input.insertText", { text: "good" });
    await own.click(".form .main");
    await own.gone(".form");
    await own.click("nav .row", "返回");
    await own.click(".view .remedies button", "继续");
    await own.see(".view .prose");
    await own.gone(".view .failure");
    await own.is("[...document.querySelectorAll('.view .mine')].length", 1);
    await own.see(".bar .pick", "gpt");
    await own.click("nav .row", "新任务");
    await own.see(".ideas");
    await own.gone(".begin .failure");
  } finally {
    await own.close();
  }
});
