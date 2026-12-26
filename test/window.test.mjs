// The built app in a real window, with a stand-in for the agent.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
const mark = path.join(project, "mark");
const store = path.join(project, "store");
fs.mkdirSync(store);
let app;

before(async () => {
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, env: { FAKE_MARK: mark, FAKE_STORE: store } });
});
after(async () => {
  await app.close();
  const saved = fs.existsSync(mark);
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  assert.ok(saved, "every agent gets to save before the app is gone");
});

const start = async (text) => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.type(text);
  await app.key("Enter");
};

test("the page has no Node and no way out", async () => {
  assert.deepEqual(await app.run("[typeof require, typeof process, Object.keys(window.studio).sort().join()]"), [
    "undefined",
    "undefined",
    "aboutCommit,ask,boot,changes,closeShell,commit,drawnShell,findFiles,keepAwake,list,mark,notify,onCalled,onNews,onShell,openShell,pickProject,read,reveal,revealOwn,save,send,sizeShell,start,stop,takeBack,undo,writeShell",
  ]);
  assert.match(await app.run("window.studio.start('x', 'C:/').catch(e => e.message)"), /not one of your projects/);
  assert.match(await app.run("window.studio.list('C:/', '').catch(e => e.message)"), /not one of your projects/);
  assert.match(await app.run(`window.studio.read(${JSON.stringify(project)}, "../x").catch(e => e.message)`), /not in this project/);
  await app.is("window.open('file:///C:/') === null", true);
  await app.run("location.href = 'https://example.com/'; new Promise(r => requestAnimationFrame(r))");
  assert.match(await app.run("location.href"), /index\.html$/);
});

test("our own type and colours are in place", async () => {
  await app.see("textarea");
  const style = (selector, name) => app.run(`getComputedStyle(document.querySelector("${selector}")).${name}`);
  for (const selector of ["body", "nav button", "textarea"]) assert.match(await style(selector, "fontFamily"), /^Geist/, selector);
  assert.equal(await style("body", "backgroundColor"), "rgb(28, 30, 35)");
  assert.equal(await style("body", "color"), "rgb(241, 243, 246)");
  await app.is("document.fonts.ready.then(f => [...f].filter(x => x.status === 'loaded').length > 0)", true);
});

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
});

test("mode and model are chosen in the message box, for this task and for the next one", async () => {
  await app.key("n", 2);
  await app.see(".pick", "fake-1");
  await app.click(".pick", "每次都问我");
  await app.click(".entry", "只做计划");
  await app.see(".pick", "只做计划");
  await app.click(".pick", "fake-1");
  await app.click(".menu .seg button", "高");
  await app.see(".seg [aria-checked=true]", "高");
  await app.click(".entry", "Fake 2");
  await app.see(".pick", "fake-2");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.is("[...document.querySelectorAll('.pick')].find(e => e.textContent.includes('fake-2')).disabled", true);
  await app.click(".pick", "只做计划");
  await app.click(".entry", "全自动");
  await app.click(".sure button", "开启");
  await app.see(".pick.hot", "全自动");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.click(".pick", "fake-2");
  await app.click(".entry", "gone");
  await app.see(".trouble", "no such model");
});

test("swarm is switched beside the mode: for the next task, between messages, and off in an opened one", async () => {
  const on = () => app.run("document.querySelector('.swarm').getAttribute('aria-pressed')");
  await app.key("n", 2);
  await app.see(".swarm");
  await app.click(".swarm");
  await app.see(".swarm[aria-pressed=true]");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  assert.equal(await on(), "true");
  await app.is("document.querySelector('.swarm').disabled", true);
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.see(".swarm:not(:disabled)");
  assert.equal(await on(), "true");
  await app.click(".swarm");
  await app.see(".swarm[aria-pressed=false]");
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.see(".swarm[aria-pressed=false]");
});

test("a saved task opens with its conversation", async () => {
  await app.click("nav .row", "整理导入顺序");
  await app.see(".prose", "整理好了");
  await app.see(".swarm[aria-pressed=false]");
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
  const cross = `([...document.querySelectorAll(".project")].find(p => p.title === ${JSON.stringify(project)})?.querySelector('[aria-label^="移除项目"]') ?? null)`;
  try {
    await own.type("wait here");
    await own.key("Enter");
    await own.see(".now");
    await own.is(`${cross} === null`, true);
    await own.key("Escape");
    await own.gone(".now");
    await own.run(`${cross}.click()`);
    await own.gone("nav .row", "wait here");
    await own.see("h1", "接下来做什么");
    await own.see(".where", path.basename(other));
    await own.type("wait there");
    await own.key("Enter");
    await own.see(".now");
  } finally {
    await own.close();
    fs.rmSync(other, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("a running task can be stopped", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.gone(".now");
});

test("the steps of a task lie on the message box, and what was not finished stays so", async () => {
  await start("steps");
  await app.see(".gist", "1/4坏文件用默认值 · 补一个测试");
  await app.is("document.querySelectorAll('.step, .todos li').length", 0);
  await app.click(".gist");
  await app.see(".todos li.done", "找到读配置的地方");
  await app.see(".todos li.active", "补一个测试");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.see(".todos li.pending", "补一个测试");
  await app.is("document.querySelectorAll('.todos li.done').length", 1);
  await app.type("which now");
  await app.key("Enter");
  await app.gone(".todos");
});

test("a message sent while a task runs is answered at once, and the task goes on", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.type("到哪了？");
  await app.key("Enter");
  await app.see(".reply", "跑完就改");
  await app.see(".item .mine", "到哪了？");
  await app.see(".now");
  await app.is("[...document.querySelectorAll('.mine')].filter(e => e.textContent.includes('到哪了')).length", 1);
  assert.equal(await app.run("document.querySelector('.talk').textContent.includes('notice')"), false);
  await app.type("mute");
  await app.key("Enter");
  await app.see(".item .mine", "mute");
  await app.gone(".waiting");
  // Its place for an answer is there until the agent has said that there will be none.
  await app.is("document.querySelectorAll('.reply').length", 1);
  await app.click(".send");
  await app.see(".note", "已停止");
});

test("a terminal that is closed before it is there leaves no error behind", async () => {
  const own = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" } });
  try {
    await own.type("hello");
    await own.key("Enter");
    await own.see(".prose");
    // The first time the terminal has to be loaded; it is closed again meanwhile.
    const { was, bad } = await own.run(`new Promise((done) => {
      const bad = [];
      addEventListener("unhandledrejection", (e) => bad.push(String(e.reason)));
      const flip = () => dispatchEvent(new KeyboardEvent("keydown", { key: "\`", code: "Backquote", ctrlKey: true }));
      flip();
      setTimeout(() => {
        const was = !!document.querySelector(".shell");
        flip();
        setTimeout(() => done({ was, bad }), 300);
      }, 0);
    })`);
    assert.deepEqual({ was, bad }, { was: true, bad: [] });
  } finally {
    await own.close();
  }
});

test("an older pure still works: no checklist, and a message waits its turn", async () => {
  const older = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, env: { FAKE_OLD: "1" } });
  try {
    await older.see(".pick", "fake-1");
    await older.is("!!document.querySelector('.swarm')", false);
    await older.type("wait");
    await older.key("Enter");
    await older.see(".now", "npm test");
    await older.type("which one");
    await older.key("Enter");
    await older.see(".prose", "fake-1");
    await older.is("document.querySelectorAll('.reply, .waiting').length", 0);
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
  await app.click(".pick", "每次都问我");
  await app.click(".entry", "只做计划");
  await app.see(".pick", "只做计划");
  await app.click(".pick", "fake-1");
  await app.click(".entry", "Fake 2");
  await app.see(".pick", "fake-2");
  await app.click(".swarm");
  await app.see(".swarm[aria-pressed=true]");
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

test("selected words can be quoted in the next message", async () => {
  await start("which to quote");
  await app.see(".end");
  await app.run(
    "getSelection().selectAllChildren(document.querySelector('.prose p')); document.dispatchEvent(new PointerEvent('pointerup'))",
  );
  await app.click(".quote", "引用");
  await app.gone(".quote");
  await app.see(".quotes .cut", "fake-1");
  await app.type("which again");
  await app.key("Enter");
  await app.gone(".quotes");
  await app.see(".mine .quoted", "fake-1");
  await app.see(".mine", "which again");
});

test("pasted pictures go out with the message and are shown, a tool's too", async () => {
  await app.key("n", 2);
  await app.see(".pick", "fake-1");
  await app.run(`(async () => {
    const canvas = new OffscreenCanvas(2400, 1200);
    canvas.getContext("2d").fillRect(0, 0, 900, 900);
    const files = new DataTransfer();
    for (const n of [1, 2]) files.items.add(new File([await canvas.convertToBlob()], n + ".png", { type: "image/png" }));
    files.items.add(new File(["x"], "broken.png", { type: "image/png" }));
    document.querySelector("textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: files, bubbles: true, cancelable: true }));
  })()`);
  await app.see(".say .thumb + dialog + .round");
  await app.is("document.querySelectorAll('.say .thumb').length", 2);
  await app.click(".say .thumbs .round");
  await app.type("shot");
  await app.key("Enter");
  await app.see(".item > .thumbs .thumb");
  await app.gone(".say .thumb");
  await app.see(".prose", "截好了");
  // Larger than a model looks at: it was made smaller.
  await app.is("document.querySelector('.item > .thumbs img').naturalWidth", 2000);
  await app.click(".item .thumb");
  await app.see("dialog.whole[open] img");
  await app.click("dialog.whole[open] button");
  await app.gone("dialog.whole[open]");
  await app.click(".item:last-child .fold");
  await app.click(".item:last-child .step .over");
  await app.see(".steps .thumb");
});

test("the workers of a swarm: who waits and who failed is seen, and nothing hides the picture", async () => {
  await start("swarm it");
  await app.see(".mates .row", "parser");
  await app.is('[...document.querySelectorAll(".mates .sign")].map(e => e.getAttribute("aria-label")).join()', "完成,失败了,待确认");
  await app.is('document.querySelectorAll(".mates .spin").length', 1);
  await app.click(".mates .row", "docs");
  await app.see(".near.is-failed", "503");
  await app.see(".hand", "review");
  await app.is('document.querySelectorAll(".graph .hand").length', 5);
  await app.click(".hand", "test-fixes");
  await app.see(".near.is-waiting", "等你决定");
  await app.is('document.querySelectorAll(".graph .hand").length', 5);
  await app.is('!!document.querySelector(".replay")', false);
});

test("in a narrow window the pane leaves what waits for the user in view", async () => {
  // The page takes a new size in with its next frame.
  const shown = (...on) =>
    app.until(`${on} of ask, graph and message box in view`, () =>
      app.run(`[".ask", ".graph", ".say"].map(s => document.querySelector(s).getBoundingClientRect().height > 0).join() === "${on}"`),
    );
  await app.call("Emulation.setDeviceMetricsOverride", { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
  await shown(true, true, false);
  await app.call("Emulation.clearDeviceMetricsOverride");
  await shown(true, true, true);
});

test("the replay ends as the swarm did: the failure stays one", async () => {
  await app.click(".ask .once");
  await app.see(".replay");
  await app.gone(".mates .spin");
  const go = (to) =>
    app.run(`(() => {
      const r = document.querySelector(".replay input");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(r, ${to});
      r.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
  await go("0");
  await app.see(".hand.is-working", "parser");
  await app.is('document.querySelectorAll(".graph .hand").length', 2);
  await go("r.max");
  await app.see(".hand.is-failed", "docs");
  await app.is('document.querySelectorAll(".hand.is-done").length', 3);
  await app.click(".tabs button", "改动");
  await app.see(".files");
  await app.gone(".graph");
  await app.click(".tabs button", "协作");
  await app.see(".hand.is-failed", "docs");
  await app.click("header .changes");
  await app.gone(".review");
});

test("the user steps in with one worker: a message to it, what went wrong, and its end", async () => {
  await app.key("n", 2);
  await app.click(".swarm[aria-pressed=false]");
  await app.see(".swarm[aria-pressed=true]");
  await app.type("swarm it");
  await app.key("Enter");
  await app.click(".mates .row", "parser");
  await app.see(".near.is-done", "parser");
  await app.is("document.querySelectorAll('.tell, .halt').length", 0);
  await app.click(".hand", "review");
  await app.see(".near.is-working .halt");
  const tell = async (text) => {
    await app.run("document.querySelector('.tell input').focus()");
    await app.call("Input.insertText", { text });
    await app.key("Enter");
  };
  await tell("只看 parser.ts");
  await app.see(".passed li", "你→ review");
  await app.see(".passed li", "只看 parser.ts");
  await app.is("document.querySelector('.tell input').value", "");
  await tell("too late");
  await app.see(".near .bad", "review is not working");
  await app.is("document.querySelector('.tell input').value", "too late");
  await app.key("Escape");
  await app.see(".near.is-working");
  await app.click(".halt");
  await app.see(".near.is-stopped", "已停止");
  await app.gone(".halt");
  await app.click("header .changes");
  await app.click(".send");
  await app.see(".note", "已停止");
});

test("a message that the stopped task never got says so, for good", async () => {
  await start("wait for the words");
  await app.see(".now", "npm test");
  await app.type("late: 再写一个命令行版本");
  await app.key("Enter");
  await app.see(".reply", "我会接着写");
  await app.see(".missed", "任务已停，这条没有做");
  await app.type("which now");
  await app.key("Enter");
  await app.see(".end");
  await app.is("document.querySelectorAll('.missed').length", 1);
  assert.deepEqual(await app.run("[...document.querySelectorAll('.mine')].map(e => e.textContent)"), [
    "wait for the words",
    "late: 再写一个命令行版本",
    "which now",
  ]);
});

test("the pane is closed at first, and opens with the tab used last in the task", async () => {
  await start("which pane");
  await app.see(".end");
  await app.gone(".review");
  await app.click("header .changes[aria-pressed=false]");
  await app.see(".tabs [aria-pressed=true]", "改动");
  await app.is("[...document.querySelectorAll('.tabs button')].map(b => b.textContent).join()", "改动,文件,终端");
  await app.click(".tabs button", "文件");
  await app.see(".leaf");
  await app.click("header .changes[aria-pressed=true]");
  await app.gone(".review");
  await app.click("header .changes");
  await app.see(".tabs [aria-pressed=true]", "文件");
  await app.key("D", 2 + 8);
  await app.see(".tabs [aria-pressed=true]", "改动");
  await app.key("D", 2 + 8);
  await app.gone(".review");
});

test("a file named in a step opens in the pane, and the way back leads to its place in the tree", async () => {
  const put = (name, content) => {
    fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
    fs.writeFileSync(path.join(project, name), content);
  };
  put("src/config.ts", "export const a = 1;\nexport const b = 2;\n");
  put("src/deep/x.ts", "x");
  put("read.md", "# 标题\n\n<b onclick='top.hurt = 1'>一</b> **重点**");
  put(
    "dot.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>top.hurt = 1</script><circle cx="5" cy="5" r="4"/></svg>',
  );
  put("data.bin", Buffer.from([0, 1, 2]));
  await start("读一下");
  await app.click(".ask .once");
  await app.see(".end");
  await app.click(".item:last-child .fold");
  await app.click(".work .fold", "读取");
  await app.click(".step .link", "src/config.ts");
  await app.see(".source pre", "export const b = 2;");
  await app.is("document.querySelector('.source pre').textContent", "1\n2");
  assert.equal(await app.run("document.querySelectorAll('.step .over[aria-expanded=true]').length"), 0, "the step stays folded");
  // What the user changed elsewhere is there when they come back.
  put("src/config.ts", "export const c = 3;\n");
  await app.run("dispatchEvent(new Event('focus'))");
  await app.see(".source pre", "export const c = 3;");
  const back = () => app.click(".review [aria-label=返回]");
  await back();
  await app.see(".leaf[aria-current=true]", "config.ts");
  await app.is("[...document.querySelectorAll('.leaf')].some(e => e.textContent.includes('x.ts'))", false);
  await app.click(".leaf[aria-expanded=false]", "deep");
  await app.see(".leaf", "x.ts");
  await app.click(".leaf", "read.md");
  await app.see(".paper h3", "标题");
  await app.see(".paper strong", "重点");
  await app.is("document.querySelectorAll('.paper b').length", 0);
  await back();
  await app.click(".leaf", "dot.svg");
  await app.until("the picture", () => app.run("document.querySelector('.image img')?.naturalWidth > 0"));
  await back();
  await app.click(".leaf", "data.bin");
  await app.see(".shut", "二进制文件3 B");
  fs.rmSync(path.join(project, "data.bin"));
  await app.run("dispatchEvent(new Event('focus'))");
  await app.see(".shut", "文件已经不在了");
  assert.equal(await app.run("typeof top.hurt"), "undefined");
  await back();
  await app.see(".leaf", "read.md");
  await app.is("[...document.querySelectorAll('.leaf')].some(e => e.textContent.includes('data.bin'))", false);
  await app.run(`[...document.querySelectorAll(".leaf")].find(e => e.textContent.includes("read.md"))
    .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 900, clientY: 200 }))`);
  await app.see(".context .entry", "复制路径");
  await app.see(".context .entry", "在文件夹中显示");
  await app.key("Escape");
  await app.click("header .changes");
  await app.gone(".review");
});

test("code has its colours: in an answer, in a change and in a file, however long", async () => {
  const colour = (selector, text) =>
    app.run(
      `getComputedStyle([...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent === ${JSON.stringify(text)})).color`,
    );
  await start("读一下");
  await app.see(".code .c-word", "export");
  const word = await colour(".code .c-word", "export");
  assert.notEqual(word, await app.run("getComputedStyle(document.querySelector('.code pre')).color"));
  await app.is("document.querySelector('.code pre').textContent", "export const load = () => ({ ...DEFAULTS });");
  await app.click(".ask .once");
  await app.gone(".ask");
  await start("change");
  await app.see(".ask .add .c-name", "reduce");
  assert.equal(await colour(".ask .add .c-word", "return"), word);
  await app.click(".ask .once");
  await app.gone(".ask");

  // Of a file only what is in sight is coloured, in the one text that it is.
  const line = "export const a = 'x'; // 注\n";
  fs.writeFileSync(path.join(project, "long.ts"), line.repeat(30_000));
  await app.key("n", 2);
  await start("读一下");
  await app.click(".ask .once");
  await app.see(".end");
  await app.click("header .changes");
  await app.click(".tabs button", "文件");
  await app.click(".leaf", "long.ts");
  await app.see(".source pre", "export");
  const places = "(CSS.highlights.get('c-string') ? [...CSS.highlights.get('c-string')] : [])";
  const first = `${places}.map(p => p.startOffset)[0]`;
  await app.is(first, 17);
  await app.run("document.querySelector('.source').scrollTop = 1e9");
  await app.until("the colours of the end", async () => (await app.run(first)) > 29_000 * line.length);
  assert.equal(await app.run(`${places}.every(p => p.startContainer.data.slice(p.startOffset, p.endOffset) === "'x'")`), true);
  assert.ok((await app.run(`${places}.length`)) < 1000);
  await app.is("document.querySelector('.source pre:last-child').childNodes.length", 1);
  await app.click(".review [aria-label=返回]");
  await app.is("CSS.highlights.size", 0);
  await app.click("header .changes");
  await app.gone(".review");
});

test("a new task gets a short name, a second try when there was none, and the user's name stays", async () => {
  await start("please name me soon, whatever else I may say in this long first message");
  await app.see("nav .row", "短名 soon");
  await app.see(".pick.title", "短名 soon");
  await start("please name me later");
  await app.see(".ask");
  await app.click(".ask .once");
  await app.see("nav .row", "短名 later");

  await start("please name me slowly");
  await app.click(".ask .once");
  await app.see(".end");
  await app.click(".pick.title", "please name me slowly");
  await app.click(".menu .entry", "改名");
  await app.see(".name");
  await app.call("Input.insertText", { text: "我起的名" });
  await app.key("Enter");
  await app.see("nav .row", "我起的名");
  await app.see(".pick.title", "我起的名");
});

test("a task can be renamed, archived, found again and brought back", async () => {
  await start("which name");
  await app.see(".end");
  await app.click(".pick.title", "which name");
  await app.click(".menu .entry", "改名");
  await app.see(".name");
  await app.call("Input.insertText", { text: "配置出错时用默认值" });
  await app.key("Enter");
  await app.see("nav .row", "配置出错时用默认值");
  await app.see(".pick.title", "配置出错时用默认值");

  await app.click(".pick.title");
  await app.click(".menu .entry", "归档");
  await app.see("h1", "接下来做什么");
  await app.gone("nav .row", "配置出错时用默认值");
  await app.click(".gone button", "撤销");
  await app.see("nav .row", "配置出错时用默认值");
  assert.deepEqual(app.settings().archived, []);

  await app.run("[...document.querySelectorAll('.line')].find(l => l.textContent.includes('配置出错')).querySelector('.small').click()");
  await app.gone("nav .row", "配置出错时用默认值");
  await app.key("k", 2);
  await app.see(".find input");
  await app.call("Input.insertText", { text: "配置 已归档" });
  await app.see(".hit[aria-selected=true]", "配置出错时用默认值");
  await app.key("Enter");
  await app.gone(".find");
  await app.see(".pick.title", "配置出错时用默认值");
  await app.see("nav .row", "配置出错时用默认值");
  assert.deepEqual(app.settings().archived, []);
});

test("on the new-task page the message box stands below the word, in the smallest window too", async () => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  const gap = () =>
    app.run(
      "document.querySelector('.ideas').getBoundingClientRect().top - document.querySelector('.word path').getBoundingClientRect().bottom",
    );
  assert.ok((await gap()) > 0);
  await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  try {
    await app.until("the small page", () => app.run("innerHeight === 480"));
    assert.ok((await gap()) > 0);
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

test("the ring around what has the focus is for the Tab key, not for a click", async () => {
  await start("which ring");
  await app.see(".end");
  const ring = "getComputedStyle(document.activeElement).outlineStyle";
  await app.run("document.querySelector('header .changes').focus()");
  // As when the user takes a picture of the screen after a click.
  await app.key("Shift");
  await app.is(ring, "none");
  await app.key("Tab");
  await app.is(ring, "solid");
  await app.run("document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await app.is(ring, "none");
});

test("a menu of the title bar leaves the page its clicks: nothing that is open drags the window", async () => {
  await start("which menu");
  await app.click("header .title");
  await app.see(".menu:popover-open");
  const drag = (part) => app.run(`getComputedStyle(document.querySelector(".menu:popover-open"), ${part}).webkitAppRegion`);
  assert.deepEqual([await drag("null"), await drag("'::backdrop'")], ["no-drag", "no-drag"]);
  await app.key("Escape");
  await app.gone(".menu:popover-open");
});

test("below an answer stands when it came, and how long it took when nothing above says so", async () => {
  await start("which time");
  await app.see(".end");
  assert.match(await app.run("document.querySelector('.end time').textContent"), /^\d\d:\d\d$/);
  await app.see(".end span", "用时 1 秒");
});

test("a right click on a task names it, pins it and marks it unread", async () => {
  await start("which menu");
  await app.see(".end");
  // Its menu is whole once the window knows that the agent has saved it.
  await app.until("the task to be saved", () =>
    app.run(
      `[...document.querySelectorAll('.line')].some(l => l.textContent.includes('which menu') && l.querySelector('[aria-label="归档"]'))`,
    ),
  );
  const right = (row) =>
    app.run(
      `[...document.querySelectorAll('.line, .project')].find(l => l.textContent.includes('${row}')).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 300 }))`,
    );
  await right("which menu");
  await app.click(".context .entry", "改名");
  await app.see(".name");
  await app.gone(".context");
  await app.call("Input.insertText", { text: "菜单里改的名" });
  await app.key("Enter");
  await app.see("nav .row", "菜单里改的名");

  await right("菜单里改的名");
  await app.click(".context .entry", "置顶");
  await app.see("nav .group", "置顶");
  await app.until("the pin in the file", () => app.settings().pinned.length === 1);
  await app.is("[...document.querySelectorAll('nav .row')].filter(r => r.textContent.includes('菜单里改的名')).length", 1);
  await right("菜单里改的名");
  await app.click(".context .entry", "取消置顶");
  await app.gone("nav .group", "置顶");

  // Five others were used since.
  await app.click("nav .faint", "旧任务");
  await right("整理导入顺序");
  await app.see(".context .entry", "归档");
  await app.key("Escape");
  await app.gone(".context");
  await app.see(".pick.title", "菜单里改的名");
});

test("a running task stands above the projects, and goes home when the pointer has left the list", async () => {
  const own = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" } });
  const move = (x, y) => own.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const box = (name) =>
    own.run(`(() => {
      const row = [...document.querySelectorAll(".line")].find(l => l.textContent.includes("${name}"));
      const { x, y, width, height } = row.getBoundingClientRect();
      const title = row.querySelector(".cut").getBoundingClientRect().width;
      return { x: x + width / 2, y: y + height / 2, title, group: row.closest("section").firstChild.textContent };
    })()`);
  const shown = (name) =>
    own.run(`[...[...document.querySelectorAll(".line")].find(l => l.textContent.includes("${name}")).querySelectorAll(".small")]
      .filter(b => getComputedStyle(b).opacity === "1").map(b => b.ariaLabel).join()`);
  try {
    await own.see("nav .row", "整理导入顺序");
    await own.gone("nav .group", "动态");
    await own.type("wait here");
    await own.key("Enter");
    await own.see(".now");
    await own.see("nav .group", "动态");
    const running = await box("wait here");
    assert.equal(running.group, "动态");
    await move(running.x, running.y);
    await own.until("only more on a running task", async () => (await shown("wait here")) === "更多");
    await own.click(".send");
    await own.see(".note", "已停止");
    await own.until("both buttons at rest", async () => (await shown("wait here")) === "归档,更多");
    assert.equal((await box("wait here")).title, running.title, "the name keeps its width");

    // Another one in front: its row stays under the pointer.
    await own.click("nav .row", "整理导入顺序");
    await own.see(".prose", "整理好了");
    assert.equal((await box("wait here")).y, running.y);
    await own.click(".line .small[aria-label=更多]");
    await own.see(".context .entry", "归档");
    await own.key("Escape");
    await own.gone(".context");
    await move(700, 300);
    await own.gone("nav .group", "动态");
    assert.notEqual((await box("wait here")).group, "动态");
  } finally {
    await own.close();
  }
});

test("the search runs commands too, and its keys stay in it", async () => {
  await start("wait for it");
  await app.see(".now");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "快捷" });
  await app.see(".hit", "快捷键");
  await app.key("Escape");
  await app.gone(".find");
  await app.see(".now");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "快捷" });
  await app.see(".hit[aria-selected=true]", "快捷键");
  await app.key("Enter");
  await app.see("h1", "快捷键");
  await app.key("Escape");
  await app.click(".send");
  await app.gone(".now");
});

test("a question is answered by its keys: for good, or no with what to do instead", async () => {
  await start("修一下别的");
  await app.see(".ask .way:focus", "允许一次");
  assert.deepEqual(await app.run("[...document.querySelectorAll('.way')].map(e => e.textContent)"), [
    "1允许一次",
    "2本任务里都允许npm test",
    "3不允许",
  ]);
  await app.until("the card takes keys", async () => {
    await app.key("2");
    return app.run("!document.querySelector('.ask:not(.leaving *)')");
  });
  await app.see(".prose", "以后不再问");
  await app.is("document.activeElement.id", "message");
  await start("再修一下");
  await app.click(".ask .no");
  await app.see(".way input:focus");
  await app.call("Input.insertText", { text: "先别跑测试" });
  await app.key("Enter");
  await app.see(".prose", "好，没有运行。先别跑测试");
  // What is being written is not taken for an answer.
  await start("写到一半");
  await app.see(".ask .way:focus");
  await app.key("x");
  await app.is("document.activeElement.id", "message");
  await app.click(".ask .once");
  await app.gone(".ask");
});

test("the card shows what an edit would change, and a long command stays in it", async () => {
  await start("change it");
  await app.see(".ask .del", "return items.length");
  assert.match(await app.run("document.activeElement.className"), /once/); // Enter answers, it does not open the file
  await app.see(".ask .add", "items.reduce");
  await app.is("document.querySelectorAll('.ask .same').length", 2);
  await app.see(".ask .always", "本任务里都允许修改文件");
  await app.click(".ask .once");
  await app.gone(".ask");
  for (const [text, always] of [
    ["chain", "本任务里都允许这条命令"],
    ["chain, in parts", "git diff, echo, cat"],
  ]) {
    await start(text);
    await app.see(".ask .always", always);
    assert.deepEqual(
      await app.run(
        "[...document.querySelectorAll('.way')].map(e => e.getBoundingClientRect().right <= e.closest('.ask').getBoundingClientRect().right)",
      ),
      [true, true, true],
    );
    await app.click(".ask .once");
    await app.gone(".ask");
  }
});

test("a row at rest under the pointer shows its whole name and project", async () => {
  const [x, y] = await app.run(
    "(() => { const r = document.querySelector('nav .line').getBoundingClientRect(); return [r.x + 60, r.y + 15]; })()",
  );
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await app.see(".peek:popover-open b");
  assert.equal(
    await app.run("document.querySelector('.peek b').textContent"),
    await app.run("document.querySelector('nav .line .cut').textContent"),
  );
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 5 });
  await app.gone(".peek");
});

test("the language and the look change at once and are kept", async () => {
  await app.click("nav .row", "设置");
  await app.click(".seg button", "English");
  await app.see("h1", "General");
  await app.click(".seg button", "Light");
  assert.equal(
    await app.run(
      "new Promise(r => { const m = matchMedia('(prefers-color-scheme: light)'); if (m.matches) r(true); m.onchange = () => r(m.matches); })",
    ),
    true,
  );
  await app.click(".switch[aria-label='When a task is done']");
  await app.see(".switch[aria-checked=false]");
  const wide = await app.run("innerWidth");
  await app.click(".pick", "Standard");
  await app.click(".menu .entry", "Extra large");
  await app.until("the page drawn larger", async () => Math.abs((await app.run("innerWidth")) - wide / 1.25) < 2);
  await app.key("-", 2);
  await app.see(".pick", "Large");
  assert.deepEqual(
    { ...app.settings(), projects: [] },
    {
      projects: [],
      theme: "light",
      lang: "en",
      archived: [],
      pinned: [],
      size: 1.1,
      notify: { waiting: true, over: false },
      mode: "ask",
      enter: "send",
      meanwhile: "answer",
      unfold: false,
      awake: false,
      shell: "",
      hints: true,
      hinted: [],
    },
  );
  await app.key("-", 2);
  await app.is("innerWidth", wide);
});

test("a setting is found by its name, here and with Ctrl+K, and the page leads to it", async () => {
  const seek = async (text) => {
    await app.run("document.querySelector('.seek input').select(); document.querySelector('.seek input').focus()");
    await app.call("Input.insertText", { text });
  };
  await seek("guard");
  await app.gone("nav .row", "Shortcuts");
  await seek("going in circles");
  await app.see("nav .row", "going in circles"); // the agent has told its settings
  await app.key("Enter");
  await app.see("h1", "Conversation");
  await app.see(".setting.sought", "going in circles");
  await seek("zzz");
  await app.see("nav .nothing");
  await app.key("Escape");
  await app.see("nav .row", "Shortcuts");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "stay awake" });
  await app.see(".hit", "Settings · General");
  await app.key("Enter");
  await app.see(".setting.sought", "Stay awake");
});

test("the message box sends with the key of the user's choice, and a message may wait its turn", async () => {
  await app.click(".seg button", "Ctrl+Enter");
  await app.click(".seg button", "Queue");
  await app.click(".switch[aria-label='Fold the work when it is done']");
  await app.click("nav .row", "Shortcuts");
  await app.see(".setting", "SendCtrlEnter");
  await app.click("nav .row", "Back");
  await app.click("nav .row", "New task");
  await app.type("wait");
  await app.key("Enter");
  await app.type("for it");
  await app.is("document.querySelector('textarea').value", "wait\nfor it");
  await app.key("Enter", 2);
  await app.see(".mine", "wait");
  await app.see(".now");
  await app.type("which one");
  await app.key("Enter", 2);
  await app.see(".prose", "fake-1");
  await app.see(".fold[aria-expanded=true]");
  await app.is("document.querySelectorAll('.reply').length", 0);
  await app.click("nav .row", "Settings");
  await app.click(".seg button", "Enter");
  await app.click(".seg button", "Answer at once");
  await app.click(".switch[aria-label='Fold the work when it is done']");
  assert.equal(app.settings().enter, "send");
});

test("archived tasks have a page, with the way back", async () => {
  await app.click("nav .row", "Archived");
  await app.see(".none", "No archived tasks");
  await app.click("nav .row", "Back");
  await app.click("[aria-label=Archive]");
  const name = await app.run("document.querySelector('.gone .cut').textContent.split(' · ')[1]");
  await app.key(",", 2);
  await app.click("nav .row", "Archived");
  await app.see(".setting", name);
  await app.click(".setting button", "Restore");
  await app.see(".none", "No archived tasks");
});

test("what a new task may do is chosen once, and full auto is asked about first", async () => {
  await app.click("nav .row", "Permissions");
  await app.click(".setting .pick", "Ask every time");
  await app.click(".menu .entry", "Full auto");
  await app.see(".sure", "Every new task will start this way.");
  await app.click(".sure button", "Cancel");
  await app.is("document.querySelector('.setting .pick').textContent", "Ask every time");
  await app.click(".menu .entry", "Plan only");
  await app.click("nav .row", "Back");
  await app.click("nav .row", "New task");
  await app.see(".bar .pick", "Plan only");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".mine", "which one");
  await app.see(".bar .pick", "Plan only");
  await app.click("nav .row", "Settings");
  await app.click("nav .row", "Permissions");
  await app.click(".setting .pick", "Plan only");
  await app.click(".menu .entry", "Ask every time");
});

test("what a project wants to run is shown whole before it may", async () => {
  await app.click("nav .row", "MCP servers");
  await app.see(".setting", "26 tools");
  await app.click(".setting button", "Reconnect");
  await app.see(".setting", "1 tool");
  await app.gone(".setting button", "Reconnect");
  await app.click(".pending-row button", "Details");
  await app.see(".details", "linear-mcp --read");
  await app.see(".details", "LINEAR_TOKEN=(not shown)");
  await app.see(".details", "All of its tools");
  await app.click(".pending-row button", "Approve");
  await app.see(".setting", "2 tools");
  await app.click("nav .row", "Hooks");
  await app.see(".setting", "scripts/notify.ps1");
  await app.click(".pending-row button", "Details");
  await app.see(".details", "scripts/format.mjs");
  await app.click(".pending-row button", "Approve");
  await app.gone(".pending-row");
  await app.click("nav .row", "Skills");
  await app.see(".setting", "release-notes");
  await app.click("nav .row", "Instruction files");
  await app.see(".setting", "Too long");
  await app.is("document.querySelectorAll('.setting').length", 3);
});

test("the agent's own settings are changed through it, and it says when it refuses", async () => {
  await app.click("nav .row", "Conversation");
  await app.click(".switch[aria-label='Compact when nearly full']");
  await app.see(".switch[aria-checked=false]");
  await app.click("nav .row", "Permissions");
  for (const [name, seen] of [
    ["bad/", ".trouble"],
    ["Makefile", ".setting .mono"],
  ]) {
    await app.click(".setting button", "Add");
    await app.is("document.activeElement.name", "name");
    await app.call("Input.insertText", { text: name });
    await app.key("Enter");
    await app.see(seen);
  }
  await app.click(".setting button", "Remove");
  await app.gone(".setting .mono");
  await app.click("nav .row", "Model services");
  await app.click(".setting .pick", "fake-1");
  await app.click(".menu .entry", "Fake 2");
  await app.see(".setting .pick", "Fake 2");
  await app.click(".setting .pick", "Fake 2");
  await app.click(".menu .entry", "fake-1");
  await app.see(".setting", "Effort");
});

test("the settings have their own sidebar, and the way back leads to what was in front", async () => {
  await app.see("nav .row", "Shortcuts");
  await app.is("[...document.querySelectorAll('nav .row')].some(e => e.textContent.includes('New task'))", false);
  await app.click("nav .row", "Shortcuts");
  await app.see(".setting", "Show or hide the sidebar");
  await app.click("nav .row", "Back");
  await app.see("nav .row", "New task");
});

test("a way to begin is written into the message box, not sent", async () => {
  await app.click("nav .row", "New task");
  await app.click(".ideas button", "uncommitted");
  await app.is("document.querySelector('textarea').value", "Review my uncommitted changes");
  await app.is("document.activeElement.tagName", "TEXTAREA");
  await app.see("h1", "What's next?");
});

test("the rail leads back to what was said, in a conversation of any length", async () => {
  await app.click("nav .row", "New task");
  for (const [i, words] of ["which one", "long", "which two", "which three"].entries()) {
    await app.type(words);
    await app.key("Enter");
    await app.run(
      `new Promise(r => { const look = () => document.querySelectorAll('.end').length > ${i} ? r() : requestAnimationFrame(look); look(); })`,
    );
  }
  await app.see(".rail [aria-current=true]", "which");
  const landed = (i) =>
    app.run(`new Promise(r => { let last = null, same = 0; const look = () => {
      const top = Math.round(document.querySelectorAll('.column > .item')[${i}].getBoundingClientRect().top - document.querySelector('.talk').getBoundingClientRect().top);
      same = top === last ? same + 1 : 0; last = top;
      same > 10 ? r(top) : requestAnimationFrame(look);
    }; look(); })`);
  await app.click(".rail button", "long");
  const top = await landed(1);
  assert.ok(Math.abs(top - 24) < 8, `it stopped at ${top}`);
  await app.see(".rail [aria-current=true]", "long");
});

test("diagrams are drawn as images, nothing in them runs, and what can't be drawn stays code", async () => {
  await app.click("nav .row", "New task");
  await app.type("draw");
  await app.key("Enter");
  await app.see(".end");
  await app.see(".drawing.mermaid");
  await app.see(".drawing.svg");
  await app.run("Promise.all([...document.querySelectorAll('.picture img')].map(i => i.decode()))");
  const sizes = await app.run("[...document.querySelectorAll('.picture img')].map(i => i.naturalWidth > 0)");
  assert.deepEqual(sizes, [true, true]);
  await app.see(".code pre", "A[[[");
  await app.click(".code button[aria-label='Show the picture']");
  await app.run(
    "new Promise(r => { const f = document.querySelector('.code iframe'); f.addEventListener('load', r, { once: true }); setTimeout(r, 1000); })",
  );
  assert.equal(await app.run("typeof window.hurt"), "undefined");
  await app.click(".picture");
  await app.see(".whole[open] img");
  // Esc closes the picture; it is not the Esc that stops a task.
  await app.is("dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))", true);
  await app.click(".whole[open] button");
  await app.gone(".whole[open]");
});
