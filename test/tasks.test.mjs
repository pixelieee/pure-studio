// A task from its first message to its end, and its process.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { clean } from "./clean.mjs";
import { agent, app, openShared, project, start, store } from "./shared.mjs";
import { openApp } from "./window.mjs";

openShared();

test("a task: the message, the question, the answer and the end", async () => {
  await start("修一下配置");
  await app.see(".mine", "修一下配置");
  await app.see(".ask .what", "npm test");
  await app.see("nav .wait", "待确认");
  await app.click(".ask .once");
  await app.see(".prose", "测试全部通过");
  await app.see(".end");
  await app.gone(".ask");
  await app.is("document.querySelectorAll('.mine').length", 1);
  // Its row still stands with those that run, and says that this one is over; there is no other project to tell it from.
  await app.see("nav .row .age", "完成");
  await app.is("document.querySelectorAll('nav .home').length", 0);
});

test("a fold names its file and how the last command went; words and the thought before them stay beside it", async () => {
  await app.see(".run > .step", "编辑 config.ts");
  await app.see(".step .bad", "退出码 1");
  // A thought alone is a row as the steps are, with its first words, and opens as they do.
  assert.equal(await app.run("!!document.querySelector('.thought.unfolded')"), false);
  await app.click(".step", "先看它怎么读");
  await app.see(".thought.unfolded", "先看它怎么读");
  // One line of words takes the room of one line, and only the arrow of its row turns.
  await app.is(
    `(() => {
      const e = document.querySelector(".thought.unfolded"), row = e.closest(".grow").previousElementSibling;
      const turned = [...row.querySelectorAll(".icon")].map((i) => getComputedStyle(i).transform !== "none");
      return [e.offsetHeight < 40, e.offsetWidth <= row.parentElement.offsetWidth, ...turned];
    })()`,
    [true, true, false, true],
  );
  await app.click(".run > .step", "编辑 config.ts");
  await app.see(".boxed .step", "编辑");
  await app.see(".prose", "先看一下现在怎么读配置");
  await app.is("[...document.querySelectorAll('.boxed .prose')].some((e) => e.textContent.includes('先看一下现在怎么读配置'))", false);
});

test("mode and model are chosen in the message box, for this task and for the next one", async () => {
  await app.key("n", 2);
  await app.see(".pick", "fake-1");
  await app.click(".pick", "手动批准");
  await app.click(".entry", "计划模式");
  await app.see(".pick", "计划模式");
  await app.click(".pick", "fake-1");
  // How hard it thinks stands at the side of the model; the keyboard gets there too.
  await app.see(".entry[aria-checked=true]", "fake-1");
  await app.run("document.querySelector('.menu:popover-open .entry[aria-checked=true]').focus()");
  await app.key("ArrowRight");
  await app.click(".beyond .entry", "高");
  await app.gone(".menu:popover-open");
  await app.see(".pick", "fake-1高");
  await app.click(".pick", "fake-1");
  await app.click(".entry", "Fake 2");
  await app.see(".pick", "fake-2");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.click(".pick", "计划模式");
  await app.click(".entry", "全自动");
  // The menu makes room for the question, which stands in the middle of the window over the shaded page.
  await app.see(".sure p", "只对这个任务生效");
  await app.gone(".menu:popover-open");
  await app.is(
    `(() => {
    const box = document.querySelector(".sure > div").getBoundingClientRect();
    const reach = [...document.querySelectorAll(".sure button")].every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
    return reach && box.height < 260 && Math.abs(box.x + box.width / 2 - innerWidth / 2) < 2 && Math.abs(box.y + box.height / 2 - innerHeight / 2) < 2;
  })()`,
    true,
  );
  await app.click(".sure .plain", "取消");
  await app.gone(".sure");
  await app.see(".pick", "计划模式");
  await app.click(".pick", "计划模式");
  await app.click(".entry", "全自动");
  await app.click(".sure .main", "开启");
  await app.see(".pick.hot", "全自动");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.click(".pick", "fake-2");
  await app.click(".entry", "gone");
  await app.see(".trouble", "no such model");
});

test("swarm is turned on in the menu of the plus, stands in the box, and is turned off there; not while it works", async () => {
  await app.key("n", 2);
  await app.gone(".swarm");
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.see(".swarm", "Swarm");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.is("document.querySelector('.swarm').disabled", true);
  await app.click(".adds");
  await app.see(".adds + .menu .entry:disabled", "Swarm");
  await app.key("Escape");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.see(".swarm:not(:disabled)");
  await app.click(".swarm");
  await app.gone(".swarm");
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.gone(".swarm");
});

test("a saved task opens with its conversation", async () => {
  await app.click("nav .row", "整理导入顺序");
  await app.see(".prose", "整理好了");
  await app.gone(".swarm");
  await app.is("document.querySelector('nav [aria-current=true] .cut').textContent", "整理导入顺序");
});

test("clicking a saved task again while it opens does not open it twice, and who goes elsewhere stays there", async () => {
  const own = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" } });
  const row = `[...document.querySelectorAll("nav .row")].find(e => e.textContent.includes("整理导入顺序"))`;
  try {
    await own.see("nav .row", "整理导入顺序");
    await own.run(`${row}.click(); [...document.querySelectorAll("nav .row")].find(e => e.textContent.includes("新任务")).click()`);
    await own.is(`${row}.parentElement.querySelectorAll(".age").length`, 1);
    await own.see("h1", "接下来做什么");
    await own.run(`${row}.click(); ${row}.click(); ${row}.click()`);
    await own.see(".prose", "整理好了");
    await own.is(`[...document.querySelectorAll("nav .row")].filter(e => e.textContent.includes("整理导入顺序")).length`, 1);
  } finally {
    await own.close();
  }
});

test("a project is removed with its tasks, but not while one of them runs", async () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "other-"));
  const own = await openApp({ agent, settings: { projects: [project, other], lang: "zh", theme: "dark" } });
  const more = `[...document.querySelectorAll(".project")].find(p => p.title === ${JSON.stringify(project)}).querySelector('[aria-label="更多"]')`;
  try {
    await own.type("wait here");
    await own.key("Enter");
    await own.see(".now");
    await own.run(`${more}.click()`);
    await own.see(".context .entry", "复制路径");
    await own.see(".context .entry:disabled", "移除项目（文件不动）运行中");
    await own.key("Escape");
    await own.gone(".context");
    await own.key("Escape");
    await own.gone(".now");
    await own.see("nav .row .age", "已停止");
    await own.run(`${more}.click()`);
    await own.click(".context .entry", "移除项目");
    await own.gone("nav .row", "wait here");
    await own.see("h1", "接下来做什么");
    await own.see(".where", path.basename(other));
    await own.type("wait there");
    await own.key("Enter");
    await own.see(".now");
    await own.is("document.querySelectorAll('nav .home').length", 0);
  } finally {
    await own.close();
    clean(other);
  }
});

test("running tasks stand under the names of their projects once they are of several", async () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "other-"));
  const own = await openApp({ agent, settings: { projects: [project, other], lang: "zh", theme: "dark" } });
  const homes = "[...document.querySelectorAll('nav .home')].map(e => e.textContent).sort().join()";
  try {
    await own.type("wait here");
    await own.key("Enter");
    await own.see(".now");
    await own.is(homes, "");
    await own.run(
      `[...document.querySelectorAll(".project")].find(p => p.title === ${JSON.stringify(other)}).querySelector('[aria-label="新任务"]').click()`,
    );
    await own.see(".where", path.basename(other));
    await own.type("wait there");
    await own.key("Enter");
    await own.see(".now");
    await own.is(
      homes,
      [project, other]
        .map((p) => path.basename(p))
        .sort()
        .join(),
    );
    // The name has a line of its own right above its task, whose title has the whole row.
    const below =
      "[...document.querySelectorAll('nav .home')].map(e => e.nextElementSibling?.querySelector('.cut').textContent).sort().join()";
    await own.is(below, "wait here,wait there");
  } finally {
    await own.close();
    clean(other);
  }
});

test("a project folds, and is found folded again", async () => {
  await app.see("nav .row", "整理导入顺序");
  await app.click(".project .folder");
  await app.gone("nav .row", "整理导入顺序");
  await app.until("the fold in the file", () => app.settings().folded.length === 1);
  await app.is("document.querySelector('.project .folder').getAttribute('aria-expanded')", "false");
  await app.click(".project .folder");
  await app.see("nav .row", "整理导入顺序");
  await app.until("no fold in the file", () => app.settings().folded.length === 0);
});

test("a running task can be stopped", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.gone(".now");
});

test("the plan stands in the conversation while the task runs, and what was not finished stays so", async () => {
  await start("steps");
  await app.see(".talk .plan .step", "计划1/4");
  // The one step is the file that was read: the checklist is none.
  await app.is("[...document.querySelectorAll('.step')].map(e => e.textContent).join()", "读取config.ts,计划1/4");
  await app.see(".plan li.done", "找到读配置的地方");
  await app.see(".plan li.active", "补一个测试");
  // Each of the three ways a step can be has a sign of its own.
  await app.is(
    `["done", "active", "pending"].map((c) => {
      const of = (part) => getComputedStyle(document.querySelector(".plan li." + c + " .tick " + part));
      return [parseFloat(of(".rim").r), of(".rim").fill !== "none", of(".arc").opacity, of("path").opacity].join("/");
    }).join()`,
    "6.3/true/0/1,6.3/false/1/0,3.4/false/0/0",
  );
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.see(".plan li.pending", "补一个测试");
  await app.is("document.querySelectorAll('.plan li.done').length", 1);
  await app.type("which now");
  await app.key("Enter");
  await app.gone(".plan li");
  // Its line is left, with how far it came; a click opens it again.
  await app.click(".plan .step", "1/4");
  await app.see(".plan li.pending", "补一个测试");
});

test("a message sent while a task runs is answered at once, and the task goes on", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.type("到哪了？");
  await app.key("Enter");
  await app.see(".at-once", "跑完就改");
  await app.see(".item .mine", "到哪了？");
  await app.see(".now");
  await app.is("[...document.querySelectorAll('.mine')].filter(e => e.textContent.includes('到哪了')).length", 1);
  assert.equal(await app.run("document.querySelector('.talk').textContent.includes('notice')"), false);
  await app.type("mute");
  await app.key("Enter");
  await app.see(".item .mine", "mute");
  await app.gone(".waiting");
  // Its place for an answer is there until the agent has said that there will be none.
  await app.is("document.querySelectorAll('.at-once').length", 1);
  await app.click(".send");
  await app.see(".note", "已停止");
});

test("the answer to a message is read while it is written", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.type("到哪了，bit by bit");
  await app.key("Enter");
  await app.is("document.querySelector('.at-once')?.textContent", "还在跑");
  await app.type("好");
  await app.key("Enter");
  await app.see(".at-once", "还在跑测试，跑完就改。");
  await app.click(".send");
  await app.see(".note", "已停止");
});

test("a message that is being answered can't be sent again: the button is there only until then", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.type("到哪了，held");
  await app.key("Enter");
  await app.see(".awaits", "立即发送");
  await app.type("到哪了，bit by bit");
  await app.key("Enter");
  await app.see(".at-once", "还在跑");
  await app.gone(".awaits");
  await app.click(".send");
  await app.see(".note", "已停止");
});

test("a message need not wait for the step under way: it is stopped, and the task goes on with the message", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.type("which one, held");
  await app.key("Enter");
  await app.click(".awaits", "立即发送");
  await app.gone(".awaits");
  await app.see(".prose", "fake-1");
  // It is there once, after the step that was stopped.
  await app.is("[...document.querySelectorAll('.mine')].map((e) => e.textContent).join()", "wait,which one, held");
  await app.is("document.querySelectorAll('.missed, .waiting, .at-once').length", 0);
});

test("where a message only waits, it can be taken up at once too", async () => {
  const own = await openApp({ agent, settings: { projects: [project], lang: "zh", meanwhile: "queue" } });
  try {
    await own.see(".pick", "fake-1");
    await own.type("wait");
    await own.key("Enter");
    await own.see(".now", "npm test");
    await own.type("which one, held");
    await own.key("Enter");
    await own.click(".awaits", "立即发送");
    await own.gone(".awaits");
    await own.see(".prose", "fake-1");
    await own.is("[...document.querySelectorAll('.mine')].map((e) => e.textContent).join()", "wait,which one, held");
  } finally {
    await own.close();
  }
});

test("an older pure still works: no checklist, and a message waits its turn", async () => {
  const older = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, env: { FAKE_OLD: "1" } });
  try {
    await older.see(".pick", "fake-1");
    await older.click(".adds");
    await older.see(".adds + .menu .entry", "图片或文件");
    await older.gone(".adds + .menu .entry", "Swarm");
    await older.key("Escape");
    await older.type("wait");
    await older.key("Enter");
    await older.see(".now", "npm test");
    await older.type("which one");
    await older.key("Enter");
    await older.see(".prose", "fake-1");
    await older.is("document.querySelectorAll('.at-once, .waiting').length", 0);
  } finally {
    await older.close();
  }
});

test("a failure is told once, in the agent's words", async () => {
  await start("fail");
  await app.see(".original", "no such model");
  await app.is("document.querySelectorAll('.note').length", 1);
});

test("one task's process dies: it says so, the others stay, and the next message starts it again", async () => {
  await start("crash");
  await app.see(".note.bad", "pure 意外退出");
  await app.click(".failure .words", "详情");
  await app.see(".original", "out of luck");
  assert.ok((await app.run("document.querySelectorAll('nav .row').length")) > 4);
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
});

test("tasks at rest give their process back, and go on where they were when they are used again", async () => {
  const session = async (name) => {
    await app.see(".prose", "fake");
    const [id] = (await app.run("[...document.querySelectorAll('.prose')].at(-1).textContent")).split(" ");
    assert.ok(fs.existsSync(path.join(store, `${id}.json`)), name);
    return id;
  };
  await start("which one");
  const first = await session("one");
  await app.click(".pick", "手动批准");
  await app.click(".entry", "计划模式");
  await app.see(".pick", "计划模式");
  await app.click(".pick", "fake-1");
  await app.click(".entry", "Fake 2");
  await app.see(".pick", "fake-2");
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.see(".swarm");
  for (const name of ["two", "three", "four"]) {
    await start(`which ${name}`);
    await session(name);
  }
  while (!fs.existsSync(path.join(store, `${first}.ended`))) await app.run("new Promise(r => requestAnimationFrame(r))");
  await app.click("nav .row", "which one");
  await app.gone(".note");
  await app.type("which again");
  await app.key("Enter");
  await app.see(".prose", `${first} fake-2 plan swarm`);
});

test("a task of an earlier window is there again, with its model", async () => {
  const again = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, env: { FAKE_STORE: store } });
  try {
    await again.click("nav .row", "which one");
    await again.see(".mine", "which one");
    await again.see(".prose", "整理好了");
    await again.see(".pick", "fake-2");
  } finally {
    await again.close();
  }
});

test("the list is there once it is written, while the rest of the reply still comes", async () => {
  await start("still writing");
  await app.see(".tray .plan .active", "先写页面");
});
