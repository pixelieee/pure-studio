// A task that went wrong: what is said about it, and what can be done, in words and in the real window.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { noticeOf } from "../src/ui/state/notices.ts";
import { causeOf, remediesFor } from "../src/ui/talk/failures.ts";
import { apply, EMPTY } from "../src/ui/talk/thread.ts";
import { openApp } from "./window.mjs";

test("the cause is told only from what the service said", () => {
  const cases = {
    "openai: 401 Incorrect API key provided": "密钥无效或没有权限",
    '401 {"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}': "密钥无效或没有权限",
    "my.own-one: 403 Forbidden": "模型服务拒绝了这次请求",
    "openai: 429 You exceeded your current quota, please check your plan": "模型服务的额度或余额不足",
    "400 Your credit balance is too low to access the API": "模型服务的额度或余额不足",
    "deepseek: 402 Insufficient Balance": "模型服务的额度或余额不足",
    "openai: 429 Rate limit reached: maximum context 10 tokens per min": "请求过于频繁，请稍后再试",
    '529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}': "模型服务繁忙",
    "openai: 503 Service Unavailable": "模型服务繁忙",
    "openai: 500 internal": "模型服务出错",
    "local: cannot connect (ECONNREFUSED)": "无法连接模型服务",
    "Connection error.": "无法连接模型服务",
    "Request timed out.": "模型服务响应超时",
    "openai: the stream stalled (nothing for 120 s)": "模型服务响应超时",
    "openai: the stream broke off (ECONNRESET)": "回复中途连接断开",
    "openai: the stream ended before the response was complete": "回复中途连接断开",
    "the conversation no longer fits gpt's context window (400 too long)": "对话超出了这个模型的上下文长度",
    "400 prompt is too long: 210000 tokens > 200000 maximum": "对话超出了这个模型的上下文长度",
    "openai: 404 The model `gpt-x` does not exist": "无法使用这个模型",
    "openai: 400 Unsupported parameter": "模型服务不接受这次请求",
    "no provider is set up": "尚未接入模型服务",
    'no provider is set up: the saved provider "corp" can\'t be used: CORP_KEY is not set': "选中的模型服务无法使用",
  };
  for (const [words, says] of Object.entries(cases)) assert.equal(causeOf(words)?.says, says, words);
  // A number in the text is no status, and what is not known stays as it is.
  for (const words of ["", "no such model", "read 500 files, then stopped", "openai: unexpected stream data: 401"])
    assert.equal(causeOf(words), null, words);
});

test("going on is offered where it can help, and after something was changed", () => {
  const key = causeOf("openai: 401 no");
  assert.deepEqual(remediesFor(key, { mended: false, packs: true }), ["key", "model"]);
  assert.deepEqual(remediesFor(key, { mended: true, packs: true }), ["go-on", "key", "model"]);
  const long = causeOf("400 prompt is too long");
  assert.deepEqual(remediesFor(long, { mended: false, packs: true }), ["compact", "new-task", "model"]);
  assert.deepEqual(remediesFor(long, { mended: false, packs: false }), ["new-task", "model"]);
  assert.deepEqual(remediesFor(null, { mended: false, packs: true }), ["go-on", "model"]);
});

test("the note of the system has our words for a failure it knows", () => {
  const ev = (event) => ({ kind: "event", agent: "agent", time: 1, event });
  const running = apply(EMPTY, [ev({ type: "user", content: "a" })]);
  const failed = (message) => noticeOf(running, apply(running, [ev({ type: "failure", message })]));
  assert.equal(failed("openai: 500 x").says, "模型服务出错");
  assert.deepEqual(failed("odd"), { about: "over", what: "出错了", detail: "odd" });
});

test("a task that failed goes on from where it was, and the key or the model can be changed right there", async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
  const agent = path.join(import.meta.dirname, "fake-pure.mjs");
  const store = path.join(project, "store"); // a process that starts again finds the conversation there
  fs.mkdirSync(store);
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh" }, env: { FAKE_STORE: store } });
  const start = async (text) => {
    await app.key("n", 2);
    await app.see("h1", "接下来做什么");
    await app.see(".pick", "fake-1"); // the process has said which conversation it is
    await app.type(text);
    await app.key("Enter");
  };
  const offers = (names) => app.is("[...document.querySelectorAll('.remedies > button')].map(e => e.innerText.trim())", names);
  const mine = (texts) => app.is("[...document.querySelectorAll('.mine')].map(e => e.innerText.trim())", texts);
  try {
    await app.see(".pick", "fake-1");
    // The service was busy: go on, with what is typed meanwhile left alone.
    const busy = "fail: openai: 503 <b>Service Unavailable</b>";
    await start(busy);
    await app.see(".note.bad", "模型服务繁忙");
    await offers(["继续", "换用其他模型"]);
    await app.is("document.querySelectorAll('.original').length", 0);
    await app.click(".words");
    await app.see(".original", "openai: 503 <b>Service Unavailable</b>");
    await app.type("还没写完");
    await app.click(".remedies button", "继续");
    await app.see(".ask .what", "npm test");
    await mine([busy, "继续"]);
    await offers([]);
    await app.is("document.querySelector('textarea').value", "还没写完");
    await app.click(".ask .once");
    await app.see(".end");

    // The model can't be used: with another one it can go on.
    await start("fail: openai: 404 The model gpt-x does not exist");
    await app.see(".note.bad", "无法使用这个模型");
    await offers(["换用其他模型"]);
    await app.click(".remedies .pick");
    await app.click(".remedies .entry", "Fake 2");
    await app.see(".bar .pick", "fake-2");
    await offers(["继续", "换用其他模型"]);

    // The key was refused: its page opens.
    await start("fail: openai: 401 Incorrect API key");
    await app.see(".note.bad", "密钥无效或没有权限");
    await offers(["更换密钥", "换用其他模型"]);
    await app.click(".remedies button", "更换密钥");
    await app.see("h1", "模型");

    // The agent's process is gone; it is started again with the conversation.
    await start("crash");
    await app.see(".note.bad", "pure 意外退出");
    // What it wrote as it went is there for who asks.
    await app.gone(".original");
    await app.click(".words", "详情");
    await app.see(".original", "out of luck");
    await offers(["继续"]);
    await app.click(".remedies button", "继续");
    await app.see(".ask .what", "npm test");
    await mine(["crash", "继续"]);

    // It was gone before it took the message in: the words stay, and go out again.
    await start("which came too soon");
    await app.see(".note.bad", "pure 意外退出");
    await mine(["which came too soon"]);
    await app.click(".remedies button", "重试");
    await app.see(".end");
    await mine(["which came too soon"]);
  } finally {
    await app.close();
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a pure that is gone is told once, and the message goes out when it is back", async () => {
  const [one, two] = ["one-", "two-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
  const agent = path.join(import.meta.dirname, "fake-pure.mjs");
  const dead = path.join(one, "dead");
  const app = await openApp({ agent, settings: { projects: [one, two], lang: "zh" }, env: { FAKE_DEAD: dead } });
  const failures = "document.querySelectorAll('.failure').length";
  const start = "localStorage.getItem('draft ')";
  try {
    await app.see(".pick", "fake-1");
    fs.writeFileSync(dead, "");
    await app.click(`.project[data-glide=${JSON.stringify(two)}] [aria-label='新任务']`);
    await app.see(".pick", path.basename(two));
    await app.type("which one");
    await app.key("Enter");
    await app.see(".remedies button", "重试");
    await app.is(failures, 1);
    await app.gone(".original");
    // Nobody else knows of this task: should the window close now, the next new-task page has the words.
    await app.is(start, "which one");
    await app.click(".remedies button", "重试");
    await app.see(".remedies button", "重试");
    await app.is(failures, 1);
    fs.rmSync(dead);
    await app.click(".remedies button", "重试");
    await app.see(".end");
    await app.is(failures, 0);
    await app.is("[...document.querySelectorAll('.mine')].map(e => e.innerText.trim())", ["which one"]);
    await app.is(start, null);
  } finally {
    await app.close();
    for (const dir of [one, two]) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a message that could not go out is in one place only, and what is typed meanwhile stays", async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
  const agent = path.join(import.meta.dirname, "fake-pure.mjs");
  const dead = path.join(project, "dead");
  const store = path.join(project, "store");
  fs.mkdirSync(store);
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh" }, env: { FAKE_DEAD: dead, FAKE_STORE: store } });
  const box = "document.querySelector('#message').value";
  const mine = "[...document.querySelectorAll('.mine')].map(e => e.innerText.trim())";
  const drafts = "Object.keys(localStorage).filter(k => k.startsWith('draft ')).map(k => localStorage.getItem(k))";
  try {
    await app.see(".pick", "fake-1");
    await app.type("crash");
    await app.key("Enter");
    await app.see(".note.bad", "pure 意外退出");
    fs.writeFileSync(dead, "");
    await app.type("which one");
    await app.key("Enter");
    await app.see(".remedies button", "重试");
    await app.is(mine, ["crash", "which one"]);
    await app.is(box, "");
    // Should the window close now, the next one has the words.
    await app.is(drafts, ["which one"]);
    await app.type("the next");
    await app.is(drafts, ["which one\n\nthe next"]);
    fs.rmSync(dead);
    await app.click(".remedies button", "重试");
    await app.see(".end");
    await app.is(mine, ["crash", "which one"]);
    await app.is(box, "the next");
    await app.is(drafts, ["the next"]);

    // Two of them, one after the other: each can still go out.
    fs.writeFileSync(dead, "");
    await app.key("a", 2);
    await app.type("crash again");
    await app.key("Enter");
    await app.see(".remedies button", "继续");
    const again = "[...document.querySelectorAll('.remedies button')].filter(e => e.textContent === '重试').length";
    await app.type("which other");
    await app.key("Enter");
    await app.is(again, 1);
    await app.type("which last");
    await app.key("Enter");
    await app.is(again, 2);
    fs.rmSync(dead);
    await app.click(".remedies button", "重试");
    await app.is(again, 1);
    await app.is(`${mine}.at(-1)`, "which other");
  } finally {
    await app.close();
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("with another key a refused task goes on, and one that ran meanwhile gets that key with its next message", async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
  const agent = path.join(import.meta.dirname, "fake-pure.mjs");
  const store = path.join(project, "store");
  const keys = path.join(project, "keys");
  fs.mkdirSync(store);
  fs.writeFileSync(keys, "");
  const env = { FAKE_STORE: store, FAKE_KEYS: keys };
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh" }, env });
  const start = async (text) => {
    await app.key("n", 2);
    await app.see("h1", "接下来做什么");
    await app.see(".pick", "gpt");
    await app.type(text);
    await app.key("Enter");
  };
  try {
    await app.see(".pick", "gpt");
    await start("wait for me");
    await app.see(".now", "npm test");
    await start("fail: openai: 401 no");
    await app.click(".remedies button", "更换密钥");
    await app.click(".service [aria-label$='更多']");
    await app.click(".menu .entry", "更换密钥");
    await app.see("input[name=key]");
    await app.run("document.querySelector('input[name=key]').select()");
    await app.call("Input.insertText", { text: "another" });
    await app.click(".form .main");
    await app.gone(".form");
    await app.click("nav .row", "返回");
    await app.is("[...document.querySelectorAll('.remedies > button')].map(e => e.innerText.trim())", ["继续", "更换密钥", "换用其他模型"]);
    await app.click(".remedies button", "继续");
    await app.see(".ask .what", "npm test");

    await app.click("nav .row", "wait for me");
    await app.see(".now", "npm test"); // it was left alone
    await app.click(".send");
    await app.see(".note", "已停止");
    await app.type("which");
    await app.key("Enter");
    await app.see(".prose", "gpt");
    const session = (await app.run("document.querySelector('.prose').textContent")).split(" ")[0];
    assert.ok(fs.existsSync(path.join(store, `${session}.ended`)), "the process with the old key has ended");
  } finally {
    await app.close();
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
