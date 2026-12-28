// The pane beside the conversation: changes, files, terminal.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { agent, app, openShared, project, start } from "./shared.mjs";
import { openApp } from "./window.mjs";

openShared();

/** The names in the row, the one in front with a star. */
const tabs = "[...document.querySelectorAll('.tab')].map(t => t.querySelector('.cut').textContent + (t.dataset.on ? '*' : '')).join()";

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

test("the pane is closed at first, opens without a tab, and is as it was left when one comes back to the task", async () => {
  await start("which pane");
  await app.see(".end");
  await app.gone(".review");
  await app.click("header .aside[aria-pressed=false]");
  await app.is(
    "[...document.querySelectorAll('.begins .opener')].map(b => b.textContent).join()",
    "改动Ctrl+Shift+D,文件Ctrl+P,终端Ctrl+`,浏览器Ctrl+T,白板",
  );
  await app.see(".begins input:focus");
  // In the smallest window too all of them are there, and the field stays where it is while one types.
  await app.call("Emulation.setDeviceMetricsOverride", { width: 700, height: 440, deviceScaleFactor: 1, mobile: false });
  await app.see(".narrow .review");
  const field = "document.querySelector('.begins input').getBoundingClientRect().top";
  await app.is(
    "(() => { const end = document.querySelector('.review').getBoundingClientRect().bottom; return [...document.querySelectorAll('.begins .opener')].filter(o => o.getBoundingClientRect().bottom <= end).length; })()",
    5,
  );
  await app.is("(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)(document.querySelector('.ways'))", 0);
  const top = await app.run(field);
  await app.call("Input.insertText", { text: "a" });
  await app.see(".begins .found");
  assert.equal(await app.run(field), top);
  await app.key("a", 2);
  await app.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 });
  await app.see(".begins .opener");
  await app.call("Emulation.clearDeviceMetricsOverride");
  await app.tab("文件");
  await app.see(".leaf");
  await app.tab("改动");
  await app.is(tabs, "文件,改动*");
  await app.key("n", 2);
  await app.gone(".review");
  await app.click("nav .row", "which pane");
  await app.is(tabs, "文件,改动*");
  await app.see(".files .none", "没有使用 git");
  await app.click("header .aside[aria-pressed=true]");
  await app.gone(".review");
  await app.click("header .aside");
  await app.is(tabs, "文件,改动*");
  await app.key("D", 2 + 8);
  await app.gone(".review");
});

test("a file named in a step opens in the pane, in a tab of its own, and leads to its place in the tree", async () => {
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
  await app.click(".run > .step", "config.ts");
  await app.click(".step .link", "config.ts");
  await app.see(".sheet:not([hidden]) .source pre", "export const b = 2;");
  await app.is("document.querySelector('.source pre').textContent", "1\n2");
  assert.equal(await app.run("document.querySelectorAll('.step .over[aria-expanded=true]').length"), 0, "the step stays folded");
  // What the user changed elsewhere is there when they come back.
  put("src/config.ts", "export const c = 3;\n");
  await app.run("dispatchEvent(new Event('focus'))");
  await app.see(".sheet:not([hidden]) .source pre", "export const c = 3;");
  await app.click(".path [aria-label=在文件里显示]");
  const back = () => app.click(".tab [role=tab]", "文件");
  await app.see(".leaf[aria-current=true]", "config.ts");
  await app.is("[...document.querySelectorAll('.leaf')].some(e => e.textContent.includes('x.ts'))", false);
  await app.click(".leaf[aria-expanded=false]", "deep");
  await app.see(".leaf", "x.ts");
  await app.click(".leaf", "read.md");
  await app.see(".paper h3", "标题");
  await app.see(".paper strong", "重点");
  await app.is("document.querySelectorAll('.paper b').length", 0);
  await back();
  await app.is(tabs, "config.ts,文件*,read.md");
  await app.click(".leaf", "dot.svg");
  await app.until("the picture", () => app.run("document.querySelector('.image img')?.naturalWidth > 0"));
  await back();
  await app.click(".leaf", "data.bin");
  await app.see(".shut", "二进制文件3 B");
  fs.rmSync(path.join(project, "data.bin"));
  await app.run("dispatchEvent(new Event('focus'))");
  await app.see(".shut", "文件已不存在");
  assert.equal(await app.run("typeof top.hurt"), "undefined");
  await back();
  await app.see(".leaf", "read.md");
  await app.is("[...document.querySelectorAll('.leaf')].some(e => e.textContent.includes('data.bin'))", false);
  await app.run(`[...document.querySelectorAll(".leaf")].find(e => e.textContent.includes("read.md"))
    .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 900, clientY: 200 }))`);
  await app.see(".context .entry", "复制路径");
  await app.see(".context .entry", "在文件夹中显示");
  await app.key("Escape");
  await app.click("header .aside");
  await app.gone(".review");
});

test("the tree opens at the file it was left at, also when others came above it", async () => {
  for (let i = 10; i < 90; i++) fs.writeFileSync(path.join(project, `t${i}.txt`), "");
  const own = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" } });
  const first = `(() => {
    const top = document.querySelector(".tree").getBoundingClientRect().top;
    return [...document.querySelectorAll(".tree .leaf")].find((e) => e.getBoundingClientRect().bottom > top + 1)?.textContent;
  })()`;
  try {
    await own.type("hello");
    await own.key("Enter");
    await own.see(".prose");
    await own.click("header .aside");
    await own.tab("文件");
    await own.see(".leaf", "t89.txt");
    await own.run("[...document.querySelectorAll('.leaf')].find((e) => e.textContent === 't40.txt').scrollIntoView()");
    await own.run("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
    await own.is(first, "t40.txt");
    await own.click("header .aside");
    await own.gone(".tree");
    for (const n of [1, 2, 3]) fs.writeFileSync(path.join(project, `a${n}.txt`), "");
    await own.click("header .aside");
    await own.see(".leaf", "a3.txt");
    await own.is(first, "t40.txt");
  } finally {
    await own.close();
    for (const f of fs.readdirSync(project).filter((f) => /^[at]\d+\.txt$/.test(f))) fs.rmSync(path.join(project, f));
  }
});

test("beside the open pane the message box keeps all of its row inside", async () => {
  const sizes = "[document.querySelector('.say'), document.querySelector('.send')].map(e => Math.round(e.getBoundingClientRect().right))";
  for (const width of [1280, 1040]) {
    await app.call("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
    await app.is(`innerWidth`, width);
    const [box, button] = await app.run(sizes);
    assert.equal(box - button, 9, `at ${width}`);
  }
  await app.call("Emulation.clearDeviceMetricsOverride");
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
  await app.click("header .aside");
  await app.tab("文件");
  await app.click(".leaf", "long.ts");
  await app.see(".sheet:not([hidden]) .source pre", "export");
  const places = "(CSS.highlights.get('c-string') ? [...CSS.highlights.get('c-string')] : [])";
  const first = `${places}.map(p => p.startOffset)[0]`;
  await app.is(first, 17);
  await app.run("document.querySelector('.source').scrollTop = 1e9");
  await app.until("the colours of the end", async () => (await app.run(first)) > 29_000 * line.length);
  assert.equal(await app.run(`${places}.every(p => p.startContainer.data.slice(p.startOffset, p.endOffset) === "'x'")`), true);
  assert.ok((await app.run(`${places}.length`)) < 1000);
  await app.is("document.querySelector('.source pre:last-child').childNodes.length", 1);
  // Behind another tab it has none, and comes back to where it was.
  await app.click(".tab [role=tab]", "文件");
  await app.is("CSS.highlights.size", 0);
  await app.click(".tab [role=tab]", "long.ts");
  await app.until("the colours of the end again", async () => (await app.run(first)) > 29_000 * line.length);
  await app.key("w", 2);
  await app.is("CSS.highlights.size", 0);
  await app.click("header .aside");
  await app.gone(".review");
});
