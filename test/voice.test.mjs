// Speaking instead of typing, with the microphone that Chromium makes up for tests.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { hearing } from "../src/ui/settings/models/speech-models.ts";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
/** Every process of the agent finds the key here that one of them was given; none yet. */
const keys = path.join(project, "keys");
let app;

before(async () => {
  fs.writeFileSync(keys, "later");
  app = await openApp({
    agent,
    env: { FAKE_KEYS: keys },
    settings: { projects: [project], lang: "zh" },
    args: ["--use-fake-device-for-media-stream"],
  });
  // To see that the microphone is let go of.
  await app.run(`{
    const lend = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (what) => (top.lent = await lend(what));
  }`);
});
after(async () => {
  await app.close();
  clean(project);
});
const draft = "document.querySelector('#message').value";
const listening = "top.lent.getTracks().some(t => t.readyState === 'live')";
const model = async (name) => {
  await app.click("nav .row", "设置");
  await app.click("nav .row", "模型服务");
  await app.click("[aria-label='语音模型 更多']");
  await app.click(".menu .entry", "更换");
  await app.see("input[name=model]");
  await app.run("document.querySelector('input[name=model]').select()");
  await app.call("Input.insertText", { text: name });
  await app.click(".form .main");
  await app.click(".prefs > div > .round");
};

test("there is no microphone before a service and its speech model are chosen", async () => {
  await app.see("h1", "接下来做什么");
  await app.gone("#voice");
  await app.click("nav .row", "设置");
  await app.click("nav .row", "模型服务");
  await app.see(".setting", "先添加有语音模型的服务，比如 OpenAI");
  await app.click(".service .plain", "添加");
  await app.see("input[name=key]");
  await app.run("document.querySelector('input[name=key]').focus()");
  await app.call("Input.insertText", { text: "good" });
  await app.click(".form .main");
  await app.run("[...document.querySelectorAll('.service .plain')].at(-1).scrollIntoView()");
  await app.gone(".setting", "先添加有语音模型的服务，比如 OpenAI");
  await app.run("[...document.querySelectorAll('.service .plain')].at(-1).click()");
  await app.is("document.querySelector('input[name=model]').value", "gpt-transcribe");
  await app.run("document.querySelector('input[name=model]').form.requestSubmit()");
  await app.see(".service", "OpenAI · gpt-transcribe");
  assert.equal(app.settings().voice, "openai/gpt-transcribe");
  await app.click(".prefs > div > .round");
  await app.see("#voice");
});

test("what is said is written at the caret, and the microphone is let go of", async () => {
  await app.type("please ");
  await app.click("#voice");
  await app.see(".voice time", "0:0");
  await app.is("[...document.querySelectorAll('.bar')].filter(b => b.offsetParent).length", 1);
  assert.equal(await app.run(listening), true);
  await app.key("m", 2);
  await app.is(draft, "please add a retry");
  await app.gone(".voice");
  await app.is(listening, false);
  await app.is("document.activeElement.id", "message");
});

test("Escape throws a recording away, and does not stop the task", async () => {
  await app.key("Enter");
  await app.see("header", "please add a retry");
  await app.click(".ask .once");
  await app.see(".end");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now");
  // The moment it is there, on a computer so busy that React puts off what it has left for later.
  await app.run(`for (const how of ["appendChild", "insertBefore"]) {
    const put = Node.prototype[how];
    Node.prototype[how] = function (node, ...at) {
      if (node.matches?.(".voice") || node.querySelector?.(".voice")) for (const since = performance.now(); performance.now() - since < 30; );
      return put.call(this, node, ...at);
    };
  }
  void new MutationObserver((_, all) => {
    if (!document.querySelector(".voice")) return;
    all.disconnect();
    window.escaped = true;
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
  }).observe(document.body, { childList: true, subtree: true })`);
  await app.click("#voice");
  await app.is("window.escaped", true);
  await app.gone(".voice");
  await app.is(listening, false);
  await app.is(draft, "");
  await app.see(".now");
  await app.click('.send[aria-label="停止"]');
  await app.gone(".now");
});

test("leaving the task ends the recording, and its words wait there", async () => {
  await app.click("#voice");
  await app.see(".voice");
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.is(listening, false);
  await app.is(draft, "");
  await app.click("nav .row", "please add a retry");
  await app.is(draft, "add a retry");
});

test("silence, a wrong model and a missing microphone are said in words", async () => {
  const says = async (words) => {
    await app.click("#voice");
    await app.click(".voice .send");
    await app.see(".trouble", words);
    await app.see("#voice");
  };
  await model("mute");
  await says("没有听到说话");
  await model("deaf");
  await says("openai: 404 no such model");
  await app.run("navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotFoundError'))");
  await app.click("#voice");
  await app.see(".trouble", "没有找到麦克风");
  await app.gone(".voice");
});

test("a page may use the microphone, and not the camera", async () => {
  await app.is("Navigator.prototype.constructor && navigator.permissions.query({ name: 'microphone' }).then(p => p.state)", "granted");
  const camera =
    "Object.getPrototypeOf(navigator.mediaDevices).getUserMedia.call(navigator.mediaDevices, { video: true, audio: true }).then(() => 'lent', e => e.name)";
  await app.is(camera, "NotAllowedError");
});

test("only services with a speech model are offered", () => {
  const known = [
    { name: "openai", configured: true },
    { name: "home", configured: true },
    { name: "deepseek", configured: true },
    { name: "later", configured: false },
  ];
  const models = [
    { provider: "home", id: "qwen3" },
    { provider: "home", id: "iic/SenseVoiceSmall" },
    { provider: "deepseek", id: "deepseek-chat" },
    { provider: "deepseek", id: "basra-1" },
    { provider: "later", id: "whisper-1" },
  ];
  assert.deepEqual(
    [...hearing(known, models)],
    [
      ["openai", "gpt-transcribe"],
      ["home", "iic/SenseVoiceSmall"],
    ],
  );
});
