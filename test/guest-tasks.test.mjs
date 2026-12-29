// A task that the agent of another maker does, in the window: chosen, worked, asked, stopped and gone on with.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { maker } from "./other-makers.mjs";
import { openApp } from "./window.mjs";

const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
fs.mkdirSync(path.join(project, "store"));
let app;
const open = async (data) =>
  openApp({
    agent: path.join(import.meta.dirname, "fake-pure.mjs"),
    settings: { projects: [project], lang: "zh", theme: "dark" },
    data,
    env: {
      FAKE_STORE: path.join(project, "store"),
      FAKE_ACP_HOME: project,
      PURE_STUDIO_MAKERS: JSON.stringify([
        maker("one", "One"),
        maker("two", "Two", "forgets older blind", { rules: true }),
        maker("three", "Three", "unsigned"),
        maker("four", "Four", "", { program: { name: "surely-not-there" } }),
      ]),
    },
  });
before(async () => {
  app = await open();
});
after(async () => {
  await app.close();
  clean(project);
});

const picker = `document.querySelector(".bar .gives")?.innerText.replaceAll("\\n", " ")`;
const entries = `[...document.querySelectorAll(".menu:popover-open:not(.beyond) > :not(hr)")].map(e => e.textContent)`;
/** Open the menu of the model and take this agent for the next task. */
async function choose(name) {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.click(".bar .gives");
  await app.click(".menu .entry", "换用其他 agent");
  await app.click(".beyond .entry", name);
}
async function say(text) {
  await app.type(text);
  await app.key("Enter");
}

test("the next task can be given to one of those that are here", async () => {
  await app.key("n", 2);
  await app.click(".bar .gives");
  await app.click(".menu .entry", "换用其他 agent");
  await app.is(`[...document.querySelectorAll(".beyond .entry")].map(e => [e.textContent, e.getAttribute("aria-checked")].join())`, [
    "pure,true",
    "One,false",
    "Two,false",
    "Three,false",
    "设置,",
  ]);
  await app.click(".beyond .entry", "One");
  await app.is(picker, "One Model 1 高");
  // What is of pure alone is not offered.
  await app.click(".adds");
  await app.see(".menu .entry", "图片或文件");
  assert.equal(await app.run(`[...document.querySelectorAll(".menu .entry")].some(e => /Swarm|扩展/.test(e.textContent))`), false);
  await app.key("Escape");
});

test("its model is chosen like that of pure, and how it may work", async () => {
  await app.click(".bar .gives");
  await app.is(entries, ["模型", "Model 1高", "Model 2", "换用其他 agent"]);
  await app.click(".menu .entry", "Model 2");
  await app.is(picker, "One Model 2");
  await app.click('[aria-label="权限模式"]');
  await app.is(entries, ["手动批准", "计划模式", "全自动"]);
  // Full auto is asked about once more, in words that are true for it.
  await app.click(".menu .entry", "全自动");
  await app.see("dialog", "它会直接改文件、运行命令，不再询问你。只对这个任务生效。");
  await app.click("dialog button", "取消");
  await app.see('[aria-label="权限模式"]', "手动批准");
});

test("it works: words, thoughts, steps with their changes, the plan", async () => {
  await say("work");
  await app.see(".prose", "It is 2 now.");
  await app.see(".prose", "Anything else?");
  await app.see("body", "Change it");
  await app.is(picker, "One Model 2");
  await app.click(".bar .gives");
  await app.is(entries, ["模型", "Model 1", "Model 2"]);
  await app.key("Escape");
  await app.click(".steps button, .fold button, button", "编辑 a.ts、b.ts");
  await app.see("button", "a.ts");
  // The task after it is one of pure again.
  await app.key("n", 2);
  await app.is(picker, "fake-1 中");
  await app.click("nav .row", "Listed name");
});

test("a command waits for the user; its own ways come in the second place, in its words", async () => {
  await say("run");
  await app.see(".ask", "npm test");
  await app.is(`[...document.querySelectorAll(".ask .rest > div")].map((d) => d.innerText.split("\\n").filter(Boolean))`, [
    ["文件夹", "/elsewhere"],
  ]);
  await app.click(".ask .other-yes");
  await app.is(entries, ["Allow npm for this session"]);
  await app.click(".ask .menu .entry", "Allow npm");
  await app.see(".prose", "Chosen: session");
  await app.gone(".ask");
  await say("run");
  await app.click(".ask .once");
  await app.see(".prose", "Chosen: yes");
  await app.gone(".ask");
  // It takes no reason for a no, so none is asked for.
  await say("run");
  await app.click(".ask .no");
  await app.see(".prose", "Chosen: no");
  await app.gone(".ask");
});

test("a file and a page are asked about as such", async () => {
  await say("elsewhere");
  for (const [title, what] of [
    ["允许读取这个文件吗？", "/elsewhere/a.txt"],
    ["允许打开这个网页吗？", "http://a.example/"],
    ["允许使用这个工具吗？", "路径/elsewhere/a.txt"],
  ]) {
    await app.see(".ask h2", title);
    await app.see(".ask", what);
    await app.click(".ask .buttons button", "拒绝");
  }
  await app.gone(".ask");
});

test("what can't be allowed just once has no button for that, and no key", async () => {
  await say("strange");
  await app.see(".ask", "rm -r b");
  await app.key("Enter", 2);
  assert.equal(await app.run("document.querySelectorAll('.ask .once').length"), 0);
  await app.click(".ask .split .pick");
  await app.is(entries, ["Always", "Something else"]);
  await app.click(".ask .menu .entry", "Always");
  await app.see(".prose", "Chosen: ever");
});

test("what is said while it works waits its turn, and stopping stops it", async () => {
  await say("wait");
  await app.see("body", "sleep");
  await say("hello");
  await app.click(".send[aria-label=停止]");
  await app.see(".prose", "You said: hello");
  await app.see(".note", "已停止");
});

test("after the app was closed it goes on in the same conversation", async () => {
  await app.close(true);
  app = await open(app.data);
  await app.click("nav .row", "Listed name");
  await app.see(".prose", "You said: hello");
  await app.is(picker, "One Model 1 高");
  await app.see('[aria-label="权限模式"]', "手动批准");
  await say("hello again");
  await app.see(".prose", "You said: hello again");
});

test("when its program falls over that is told by its name, and it goes on as it was", async () => {
  await app.click('[aria-label="权限模式"]');
  await app.click(".menu .entry", "计划模式");
  await app.see('[aria-label="权限模式"]', "计划模式");
  await say("crash");
  await app.see(".failure", "One 意外退出");
  await app.click(".failure button", "继续");
  await app.see(".prose", "You said: 继续");
  await app.see('[aria-label="权限模式"]', "计划模式");
  await app.is(picker, "One Model 1 高");
});

test("one that can't open a conversation again says so", async () => {
  await choose("Two");
  await app.is(picker, "Two");
  // What its own settings let through is not asked about, and that is said where asking is chosen.
  await app.click('[aria-label="权限模式"]');
  await app.see(".menu:popover-open .entry", "手动批准它自己的设置允许的除外");
  await app.key("Escape");
  await app.click(".adds");
  await app.see(".menu .entry", "文件");
  assert.equal(await app.run(`[...document.querySelectorAll(".menu .entry")].some(e => e.textContent.includes("图片"))`), false);
  await app.key("Escape");
  await say("called by its name");
  await app.see(".prose", "You said: called by its name");
  await app.see("nav .row", "A name of its own");
  // There is nothing to choose, so there is no button.
  await app.see(".doer", "Two");
  await app.close(true);
  app = await open(app.data);
  await app.click("nav .row", "A name of its own");
  await app.see(".trouble", "Two: 它无法继续以前的对话");
});

test("without a sign-in the message stays, and goes out after it", async () => {
  await choose("Three");
  await app.is("document.querySelector('.bar .trouble')?.textContent", "还没有登录");
  await say("hello three");
  await app.see(".failure", "Three: 还没有登录");
  await app.click(".failure button", "登录");
  await app.click('[aria-label="Three 登录"]');
  await app.see(".other", "Three1.2.3已登录");
  await app.click(".prefs > div > .round");
  await app.click(".failure button", "重试");
  await app.see(".prose", "You said: hello three");
});
