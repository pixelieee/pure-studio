// The tabs of the pane: their order as plain data, and the row in the real window under the mouse and the keys.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { beside, drop, foldersOf, frontTab, idOf, isShort, lastOf, move, NO_TABS, partsOf, put, runsIn } from "../src/ui/pane/tabs.ts";
import { agent, app, openShared, project, start } from "./shared.mjs";
import { openApp } from "./window.mjs";

openShared();
execFileSync("git", ["init", "-q"], { cwd: project });

const file = (at) => ({ kind: "file", path: at });
const rowOf = (tabs) => tabs.row.map(idOf);

test("a tab is there once; without the one in front, the one looked at before is", () => {
  let tabs = ["a", "b", "c"].reduce((all, f) => put(all, file(f)), put(NO_TABS, { kind: "files" }));
  tabs = put(tabs, file("a"));
  assert.deepEqual(rowOf(tabs), ["files", "file a", "file b", "file c"]);
  assert.equal(idOf(frontTab(tabs)), "file a");
  tabs = drop(tabs, (id) => id === "file a");
  assert.equal(idOf(frontTab(tabs)), "file c");
  tabs = drop(tabs, (id) => id === "file b");
  assert.equal(idOf(frontTab(tabs)), "file c");
  assert.equal(frontTab(drop(tabs, () => true)), undefined);
  assert.equal(beside(tabs, 1), "files");
  assert.equal(beside(tabs, -1), "files");
  assert.equal(beside(NO_TABS, 1), "");
  assert.deepEqual(put(put(NO_TABS, { kind: "crew" }), { kind: "crew" }).row, [{ kind: "crew" }]);
});

test("a tab takes another place, and the others keep their order", () => {
  const tabs = ["a", "b", "c"].reduce((all, f) => put(all, file(f)), NO_TABS);
  assert.deepEqual(rowOf(move(tabs, "file a", 2)), ["file b", "file c", "file a"]);
  assert.deepEqual(rowOf(move(tabs, "file c", 0)), ["file c", "file a", "file b"]);
  assert.deepEqual(rowOf(move(tabs, "file a", -1)), ["file a", "file b", "file c"]);
  assert.equal(idOf(frontTab(move(tabs, "file a", 2))), "file c");
  assert.equal(lastOf(tabs, "terminal"), undefined);
});

test("files of one name are told apart by as much of their folder as it takes", () => {
  const files = ["src/ui/index.ts", "src/main/index.ts", "test/main/index.ts", "index.ts", "src/a.ts"];
  const tabs = files.reduce((all, f) => put(all, file(f)), NO_TABS);
  assert.deepEqual(Object.fromEntries(foldersOf(tabs)), {
    "src/ui/index.ts": "ui",
    "src/main/index.ts": "src/main",
    "test/main/index.ts": "test/main",
    "index.ts": "",
  });
});

test("a terminal is named after what runs in it, and not after the folder or the shell", () => {
  const cmd = "C:\\Windows\\System32\\cmd.exe";
  assert.equal(runsIn(`${cmd} - npm  run dev`, "CMD"), "npm run dev");
  assert.equal(runsIn(`Administrator: ${cmd} - node`, "CMD"), "node");
  assert.equal(runsIn("npm run dev", "PowerShell"), "npm run dev");
  assert.equal(runsIn("vim", "zsh"), "vim");
  for (const title of [cmd, "Windows PowerShell", "PowerShell", "me@here: ~/work", "MINGW64:/c/work", "~/work", ""])
    assert.equal(runsIn(title, "PowerShell"), "", title);
});

const names = "[...document.querySelectorAll('.tab')].map(t => t.querySelector('.cut').textContent + (t.dataset.on ? '*' : '')).join()";
const put_ = (name, text = name) => {
  fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
  fs.writeFileSync(path.join(project, name), text);
};
const middle = (selector) =>
  app.run(
    `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`,
  );
const mouse = (type, x, y, button = "left") => app.call("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 });
/** Search for a file and take the first one found. */
const open = async (name) => {
  await app.key("p", 2);
  await app.see(".sheet:not([hidden]) .hunt input:focus");
  await app.call("Input.insertText", { text: name });
  await app.see(".sheet:not([hidden]) .found .hit[aria-selected=true]", name);
  await app.key("Enter");
  await app.see(".tab[data-on]", name);
};

test("files open by a search, change their places under the mouse, and close by it", async () => {
  for (const f of ["one.txt", "two.txt", "three.txt"]) put_(f);
  // Room for all of them, so that none is scrolled out of the mouse's reach.
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1900, height: 800, deviceScaleFactor: 1, mobile: false });
  await start("which tabs");
  await app.see(".end");
  await app.key("B", 2 + 8);
  await app.see(".begins input:focus");
  await app.call("Input.insertText", { text: "nothing like it" });
  await app.see(".found .none", "没有结果");
  await app.key("Escape");
  await app.see(".begins .opener", "终端");
  await app.call("Input.insertText", { text: "one.t" });
  await app.see(".found .hit", "one.txt");
  await app.key("Enter");
  await app.see(".sheet .source", "one.txt");
  await open("two.txt");
  // Enter does not wait to be pressed until the files are found, and takes none that answers earlier letters.
  await app.key("p", 2);
  await app.see(".hunt input:focus");
  await app.is("document.querySelector('.hunt input').value", "");
  await app.call("Input.insertText", { text: "t" });
  await app.see(".found .hit");
  await app.call("Input.insertText", { text: "hree" });
  await app.key("Enter");
  await app.is(names, "one.txt,文件,two.txt,three.txt*");

  const [x, y] = await middle(".tab");
  const [far] = await middle(".tab:nth-child(3)");
  await mouse("mousePressed", x, y);
  await mouse("mouseMoved", x + 20, y);
  await app.see(".tab.lifted", "one.txt");
  await mouse("mouseMoved", far + 30, y);
  await mouse("mouseReleased", far + 30, y);
  await app.is(names, "文件,two.txt,one.txt*,three.txt");
  // Escape puts it back, and the task has not been stopped by it.
  const [from] = await middle(".tab");
  await mouse("mousePressed", from, y);
  await mouse("mouseMoved", from + 40, y);
  await mouse("mouseMoved", far, y);
  await app.see(".tab.lifted", "文件");
  await app.key("Escape");
  await app.gone(".tab.lifted");
  await mouse("mouseReleased", far, y);
  await app.is(names, "文件*,two.txt,one.txt,three.txt");

  await mouse("mousePressed", far, y, "middle");
  await mouse("mouseReleased", far, y, "middle");
  await app.is(names, "文件*,two.txt,three.txt");
  await app.click(".tab[data-on] .shutter");
  await app.is(names, "two.txt,three.txt*");
  await app.key("Tab", 2);
  await app.is(names, "two.txt*,three.txt");
  await app.key("Tab", 2 + 8);
  await app.is(names, "two.txt,three.txt*");
  await app.key("w", 2);
  await app.key("w", 2);
  await app.see(".begins");
  await app.key("w", 2);
  await app.gone(".review");
});

test("a name that has too little room keeps its ending", async () => {
  assert.deepEqual(partsOf("package.json"), ["package", ".json"]);
  assert.deepEqual(partsOf(".gitignore"), [".gitignore", ""]);
  for (const name of ["tsconfig.json", "localhost:4999", "改动", "一二三四五六七八"]) assert.ok(isShort(name), name);
  for (const name of ["localhost:5173/slow", "一二三四五六七八九"]) assert.ok(!isShort(name), name);
  assert.deepEqual(partsOf("a.b.test.mjs"), ["a.b.test", ".mjs"]);
  const names = ["a-name-that-is-long.json", "another-name-that-is.toml", "one-more-long-name.yaml", "the-last-long-name.html"];
  for (const name of names) put_(name, "x");
  for (const name of names) await open(name);
  const ends = `[...document.querySelectorAll('.tab .ended')].map(e => {
    const range = document.createRange();
    range.selectNode(e.childNodes[1]);
    const [ending, all, stem] = [range, e, e.firstChild].map(x => x.getBoundingClientRect());
    return ending.right <= all.right + 1 && stem.width > 20 && e.firstChild.scrollWidth > stem.width;
  })`;
  await app.is(ends, [true, true, true, true]);
  for (const name of names) {
    await app.click(`.tab .shutter[aria-label*='${name}']`);
    await app.gone(".tab", name);
  }
});

test("a tab is as wide under the pointer as without it, so that the next one is where one aims", async () => {
  await app.key("p", 2);
  await open("one.txt");
  await open("a-name-that-is-long.json");
  await open("two.txt");
  await app.tab("文件");
  const widths = "[...document.querySelectorAll('.tab')].map(t => t.offsetWidth).join()";
  const before = await app.run(widths);
  for (const n of [1, 2, 3, 4]) {
    const [x, y] = await middle(`.tab:nth-child(${n})`);
    await mouse("mouseMoved", x, y, "none");
    await app.is(`document.querySelector('.tab:nth-child(${n})').matches(':hover')`, true);
    assert.equal(await app.run(widths), before);
  }
  // Also when another one is in front.
  await app.click(".tab [role=tab]", "one");
  await app.see(".tab[data-on]", "one");
  assert.equal(await app.run(widths), before);
  for (const name of ["one.txt", "a-name-that-is-long.json", "two.txt"]) await app.click(`.tab .shutter[aria-label*='${name}']`);
  await app.gone(".tab", "two");
});

test("the keys walk along the row, move a tab and close it", async () => {
  await app.key("p", 2);
  await open("one.txt");
  await open("two.txt");
  await app.run("document.querySelector('[role=tab][aria-selected=true]').focus()");
  await app.key("ArrowRight");
  await app.is(names, "文件*,one.txt,two.txt");
  await app.is("document.activeElement.getAttribute('aria-selected')", "true");
  await app.key("ArrowRight");
  await app.key("PageDown", 2 + 8);
  await app.is(names, "文件,two.txt,one.txt*");
  await app.key("Delete");
  await app.is(names, "文件*,two.txt");
  await app.is("document.activeElement.textContent", "文件");
  await app.is("document.querySelector('.sheet:not([hidden])').getAttribute('aria-labelledby') === document.activeElement.id", true);
});

test("the width comes from the window, and never from what a tab holds", async () => {
  put_("wide.txt", `${"a very long line ".repeat(400)}\n`);
  put_("wide.md", `# ${"long".repeat(500)}\n\n\`\`\`\n${"x".repeat(5000)}\n\`\`\`\n`);
  for (const f of ["wide.txt", "wide.md"]) await open(f);
  await app.tab("改动");
  await app.see(".in-changes .file", "wide.txt");
  await app.tab("终端");
  await app.see(".xterm");
  const measures = "['.review', '.front', 'main'].map(s => document.querySelector(s).offsetWidth)";
  for (const window of [1100, 1440, 1920]) {
    await app.call("Emulation.setDeviceMetricsOverride", { width: window, height: 800, deviceScaleFactor: 1, mobile: false });
    await app.is("innerWidth", window);
    const [, , page] = await app.run(measures);
    const pane = Math.max(380, Math.min(720, page * 0.42));
    for (const tab of ["wide.txt", "wide.md", "文件", "改动", "PowerShell"].filter(
      (t) => process.platform === "win32" || t !== "PowerShell",
    )) {
      await app.click(".tab [role=tab]", tab);
      await app.see(".tab[data-on]", tab);
      let is, talk;
      // The page is laid out again a moment after the window has its new size.
      const fits = async () => {
        [is, talk] = await app.run(measures);
        return Math.abs(is - pane) <= 1;
      };
      await app.until("", fits).catch(() => assert.fail(`${tab} at ${window}: ${is}, not ${pane}`));
      assert.ok(talk >= 420 && is + talk === page, `the conversation beside ${tab} at ${window}: ${talk}`);
    }
  }
  await app.call("Emulation.clearDeviceMetricsOverride");
  for (const tab of ["wide.txt", "wide.md", "改动"]) {
    await app.click(".tab [role=tab]", tab);
    await app.key("w", 2);
  }
});

test("its edge is dragged, and a double click brings the usual width back", async () => {
  const width = "document.querySelector('.review').offsetWidth";
  const usual = await app.run(width);
  const [x, y] = await middle("[aria-label=右侧栏的宽度]");
  const drag = async (from, to) => {
    await mouse("mousePressed", from, y);
    await mouse("mouseMoved", to, y);
    await mouse("mouseReleased", to, y);
  };
  await drag(x, x - 60);
  await app.is(width, usual + 60);
  await app.until("the width to be kept", () => app.settings().pane === usual + 60);
  await drag(x - 60, 300);
  await app.is("document.querySelector('.front').offsetWidth", 420);
  await drag((await middle("[aria-label=右侧栏的宽度]"))[0], 5000);
  await app.is(width, 380);
  await app.run("document.querySelector('[aria-label=右侧栏的宽度]').focus()");
  await app.key("ArrowLeft");
  await app.is(width, 390);
  await app.until("the width to be kept", () => app.settings().pane === 390);
  await app.run("document.querySelector('[aria-label=右侧栏的宽度]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))");
  await app.is(width, usual);
  await app.until("no width to be kept", () => app.settings().pane === 0);
});

test("without room beside the conversation it lies over it, above the message box, with nothing of it left beside, until Escape", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
  await app.see("main.narrow");
  const free =
    "document.querySelector('.review').getBoundingClientRect().left - document.querySelector('main').getBoundingClientRect().left";
  await app.is(free, 0);
  await app.is("document.querySelector('.review').offsetWidth === document.querySelector('main').clientWidth", true);
  await app.is(
    "document.querySelector('.review').getBoundingClientRect().bottom <= document.querySelector('.foot').getBoundingClientRect().top + 1",
    true,
  );
  // The message box works as ever, and gets the keyboard back.
  await app.type("noch da");
  await app.is("document.querySelector('#message').value", "noch da");
  await app.run("document.querySelector('[role=tab][aria-selected=true]').focus()");
  await app.key("Escape");
  await app.gone(".review");
  await app.is("document.activeElement.id", "message");
  await app.key("B", 2 + 8);
  await app.see(".review");
  await app.click("header .aside");
  await app.gone(".review");
  await app.run("(() => { const m = document.querySelector('#message'); m.focus(); m.select(); })()");
  await app.key("Delete");
  await app.key("B", 2 + 8);
  await app.call("Emulation.clearDeviceMetricsOverride");
  await app.gone("main.narrow");
});

test("over the whole width nothing is below it but a question and what the task does, and one comes back to what it said", async () => {
  const covered = "document.querySelector('.review').offsetWidth === document.querySelector('main').offsetWidth";
  await app.click(".widen");
  await app.is(covered, true);
  await app.is("getComputedStyle(document.querySelector('.view')).interactivity", "inert");
  await app.gone(".behind"); // nothing was said since
  const low = "Math.round(document.querySelector('.review').getBoundingClientRect().bottom)";
  await app.is(`${low} === Math.round(document.querySelector('main').getBoundingClientRect().bottom)`, true);
  await app.is("document.getElementById('message').offsetHeight", 0);
  // To write is to come back. In a terminal the keys are its own.
  await app.run("document.activeElement.blur()");
  await app.key("l", 2);
  await app.is(covered, false);
  await app.is("document.activeElement.id", "message");
  await app.type("读一下");
  await app.key("Enter");
  await app.click(".widen");
  await app.see(".ask");
  await app.is("document.querySelector('.ask').getBoundingClientRect().bottom <= innerHeight", true);
  await app.is(
    "document.querySelector('.review').getBoundingClientRect().bottom <= document.querySelector('.ask').getBoundingClientRect().top",
    true,
  );
  await app.gone(".behind");
  await app.click(".ask .once");
  await app.see(".behind:not(:has(.beat))");
  await app.is(covered, true);
  const said = "[...document.querySelectorAll('.view .item:last-child .prose')].at(-1).textContent.slice(0, 4)";
  assert.equal((await app.run("document.querySelector('.behind').textContent")).slice(0, 4), await app.run(said));
  await app.click(".behind");
  await app.is(covered, false);
  await app.gone(".behind");
  await app.is("getComputedStyle(document.querySelector('.view')).interactivity", "auto");
});

test("over the whole width one sees what the task does, and what came back at once", async () => {
  await start("wait here");
  await app.see(".mates, .now");
  await app.key("B", 2 + 8);
  await app.see(".review");
  const covered = "document.querySelector('.review').offsetWidth === document.querySelector('main').offsetWidth";
  if (!(await app.run(covered))) await app.click(".widen");
  await app.see(".behind", "npm test");
  const write = async (words) => {
    await app.run("document.activeElement.blur()");
    await app.key("l", 2);
    await app.is("document.activeElement.id", "message");
    await app.type(words);
    await app.key("Enter");
    await app.is("document.getElementById('message').value", "");
    await app.click(".widen");
    await app.is(covered, true);
  };
  await write("还要多久");
  await app.see(".behind");
  await app.click(".behind");
  await app.gone(".behind");
  // Also while the task waits for an answer, which the conversation says itself.
  await start("读一下");
  await app.see(".ask");
  await app.key("B", 2 + 8);
  await app.click(".widen");
  await app.gone(".behind");
  await app.see(".ask");
});

test("each terminal has a shell of its own, which ends with its tab", async () => {
  const own = await openApp({
    agent,
    settings: { projects: [project], lang: "zh", theme: "light" },
    env: { PURE_STUDIO_SHELL: process.execPath, NODE_REPL_HISTORY: "", NO_COLOR: "1" },
  });
  const grave = (modifiers) =>
    own.call("Input.dispatchKeyEvent", { type: "keyDown", key: "`", code: "Backquote", windowsVirtualKeyCode: 192, modifiers });
  const says = (what) =>
    own.until(`"${what}" in the terminal`, async () =>
      (await own.run("document.querySelector('.xterm-rows')?.innerText ?? ''")).includes(what),
    );
  const line = async (text) => {
    await own.call("Input.insertText", { text });
    await own.key("Enter");
  };
  const alive = (pid) => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  const pidOf = async (n) => {
    await own.until("the keyboard in the terminal", () => own.run("!!document.activeElement.closest('.shell')"));
    await says(">");
    const at = path.join(project, `pid${n}`);
    await line(`require('fs').writeFileSync(${JSON.stringify(at)}, String(process.pid)); process.title = 'job ${n}'`);
    return own.until("its number", () => fs.existsSync(at) && Number(fs.readFileSync(at, "utf8")));
  };
  try {
    await own.type("which shells");
    await own.key("Enter");
    await own.see(".end");
    await grave(2);
    const first = await pidOf(1);
    // From inside the terminal, too.
    await grave(2 + 8);
    await own.is("document.querySelectorAll('.tab.is-terminal').length", 2);
    const second = await pidOf(2);
    assert.notEqual(first, second);
    if (process.platform === "win32") await own.see(".tab[data-on]", "job 2");
    await own.click(".tab[data-on] .shutter");
    await own.until("the end of its shell", () => !alive(second));
    assert.ok(alive(first));
    await own.is("document.querySelectorAll('.tab.is-terminal').length", 1);
    await says("job 1");
    // The shells of a task that leaves the window end too.
    await grave(2);
    await own.type("/arch");
    await own.key("Enter");
    await own.see("h1", "接下来做什么");
    await own.until("the end of the first shell", () => !alive(first));
  } finally {
    await own.close();
  }
});
