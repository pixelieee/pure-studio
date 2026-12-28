// What the user does with the changes in the pane, in the real window and a real repository.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
const git = (...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project, encoding: "utf8" });
const put = (name, text) => {
  fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
  fs.writeFileSync(path.join(project, name), text);
};
let app;

before(async () => {
  git("init", "-q", "-b", "main");
  put("src/cart.mjs", "export function total(items) {\n  return items.length;\n}\n");
  put("old.txt", "one\ntwo\n");
  git("add", ".");
  git("commit", "-qm", "first");
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "light" } });
});
after(async () => {
  await app.close();
  clean(project);
});

const start = async (text) => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.type(text);
  await app.key("Enter");
};
/** Put the pointer on a line of the changes. */
const point = async (text) => {
  await app.see(".lines tr", text);
  const [x, y] = await app.run(`(() => {
    const r = [...document.querySelectorAll(".lines tr")].find(e => e.textContent.includes(${JSON.stringify(text)})).getBoundingClientRect();
    return [r.x + 120, r.y + r.height / 2];
  })()`);
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
};
const write = (text) => app.call("Input.insertText", { text });

/** The cart as it is when the first task begins. */
const first = "export function total(items) {\n  return items.reduce((n, i) => n + i.price, 0);\n}\n";

test("comments stay with their lines and go out together, also while the task runs", async () => {
  put("src/cart.mjs", first);
  put("new.txt", "a\nb\n");
  await start("which first");
  await app.see(".end");
  await app.key("D", 2 + 8);
  await app.click(".sub button.name"); // there once it is known what the task changed: nothing
  await app.click(".menu .entry", "全部未提交的改动");
  await app.see(".file");
  await app.gone(".deal .main", "条评论");
  // No line is marked before the pointer is on one: the menu lay over them.
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 400, y: 300 });
  await app.is("document.querySelectorAll('.mark-line.seen').length", 0);
  await point("items.reduce");
  await app.click(".mark-line.seen");
  await app.see(".comment textarea:focus");
  await write("空的时候呢？");
  await app.key("Enter");
  await app.see(".comment .words", "空的时候呢？");
  await app.see(".deal .main", "发送 1 条评论");

  // The keys reach every line too; Escape leaves nothing behind.
  await app.run("document.querySelectorAll('.mark-line')[1].focus()");
  await app.key("ArrowDown");
  await app.is("document.activeElement.getAttribute('aria-label')", "第 3 行，写评论");
  // The page moved under a pointer at rest, which says that it is over a line now.
  await app.run(`[...document.querySelectorAll('.lines [data-at]')].find((l) => l.textContent.includes("items.reduce"))
    .dispatchEvent(new PointerEvent("pointerover", { bubbles: true }))`);
  await app.key("ArrowUp");
  await app.key("ArrowUp");
  await app.is("document.activeElement.getAttribute('aria-label')", "第 2 行，写评论");
  await app.key("ArrowUp");
  await app.is("document.activeElement.getAttribute('aria-label')", "第 1 行，写评论");
  await app.key("ArrowDown");
  await app.click(".mark-line:focus");
  await app.see(".comment textarea:focus");
  await app.key("Escape");
  await app.gone(".comment textarea");
  await app.is("document.activeElement.getAttribute('aria-label')", "第 2 行，写评论");
  await app.is("document.querySelectorAll('.comment').length", 1);

  // Half written, it is still there after another tab; and the line has moved meanwhile.
  await app.click(".comment .words");
  await app.see(".comment textarea:focus");
  await write("要返回 0");
  await app.tab("文件");
  await app.see(".leaf");
  put("src/cart.mjs", "// 购物车\nexport function total(items) {\n  return items.reduce((n, i) => n + i.price, 0);\n}\n");
  await app.tab("改动");
  await app.see(".lines tr", "购物车");
  await app.is("document.querySelector('.comment textarea').value", "空的时候呢？要返回 0");
  await app.is("document.querySelector('.noted').previousElementSibling.textContent.includes('items.reduce')", true);
  await app.gone(".deal .main", "条评论");
  await app.key("Enter");

  // The task runs: the message box keeps its words, and the comments go to the task at once.
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.type("还没写完");
  await app.click(".deal .main", "发送 1 条评论");
  await app.gone(".comment");
  await app.gone(".deal .main", "条评论");
  await app.see(".mine .about", "src/cart.mjs:3return items.reduce((n, i) => n + i.price, 0);");
  await app.see(".mine", "空的时候呢？要返回 0");
  await app.see(".at-once", "还在跑测试");
  await app.is("document.querySelector('#message').value", "还没写完");
  await app.key("Escape");
  await app.see(".note", "已停止");
});

test("a comment whose file is not changed any more is still there, with its line", async () => {
  await point("购物车");
  await app.click(".mark-line.seen");
  await app.see(".comment textarea:focus");
  await write("不对");
  await app.key("Enter");
  await app.see(".deal .main", "条评论");
  put("src/cart.mjs", first);
  await app.see(".sub button.name"); // what the task changed is known
  await app.tab("文件");
  await app.tab("改动");
  await app.see(".file .base", "new.txt");
  await app.see(".sub .name", "全部未提交的改动"); // chosen above, and it stays so behind another tab
  await app.click(".sub button.name");
  await app.click(".review .entry", "这个任务的改动");
  await app.see(".file .was", "购物车");
  await app.is("document.querySelectorAll('.file').length", 1);
  await app.see(".deal .main", "发送 1 条评论");
  await app.click(".comment [aria-label=删除评论]");
  await app.gone(".comment");
  await app.gone(".deal .main", "条评论");
  await app.see(".files .none", "没有改动");
});

const read = (name) => fs.readFileSync(path.join(project, name), "utf8").replaceAll("\r\n", "\n");

test("in a narrow window the pane makes way for a message that goes out", async () => {
  await start("which narrow");
  await app.see(".end");
  await app.call("Emulation.setDeviceMetricsOverride", { width: 800, height: 700, deviceScaleFactor: 1, mobile: false });
  try {
    await app.key("D", 2 + 8);
    await app.see("main.narrow .review");
    await app.run("document.getElementById('message').focus()");
    await app.type("which one is that");
    await app.see("main.narrow .review");
    await app.key("Enter");
    await app.gone(".review");
    await app.see(".mine", "which one is that");
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

test("the changes and a file are where they were left when the pane opens again", async () => {
  put("a.txt", "short\n");
  put("long.txt", Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n"));
  const list = ".sheet:not([hidden]) .scroll:not(.lines)";
  // What stands at the top; how many px that is from the beginning depends on what has been drawn above it.
  const top = `(() => {
    const list = document.querySelector("${list}");
    if (!list?.scrollTop) return "the beginning";
    const { top } = list.getBoundingClientRect();
    const [text] = [...list.querySelectorAll("tr")].filter(r => r.getBoundingClientRect().bottom > top + 1).map(r => r.textContent);
    return text ?? String(Math.round(list.scrollTop));
  })()`;
  const folded = "document.querySelector('.over[aria-label=\"a.txt\"]').getAttribute('aria-expanded')";
  // The window hears of it with its next frame.
  const scroll = (to) =>
    app.run(`document.querySelector("${list}").scrollTop = ${to}; new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  await start("which place");
  await app.see(".end");
  await app.key("D", 2 + 8);
  await app.click(".sub button.name"); // the task itself has changed nothing
  await app.click(".menu .entry", "全部未提交的改动");
  await app.see(".lines tr", "line 199");
  await app.click(".over[aria-label='a.txt']");
  await app.is(folded, "false");
  await scroll(1200);
  let line = await app.run(top);
  assert.match(line, /line \d\d/);
  // Closed and opened again.
  await app.click("header .aside[aria-pressed=true]");
  await app.gone(".review");
  await app.click("header .aside");
  await app.is(top, line);
  assert.equal(await app.run(folded), "false");
  // As long as the pane is closed a file comes that stands above. It is closed while the changes are still being read.
  await app.run(`(async () => {
    const press = () => document.querySelector("header .aside").click();
    press();
    press();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    press();
  })()`);
  put("Early.txt", "new\n");
  await app.click("header .aside");
  await app.see(".in-changes .file .base", "Early.txt");
  await app.is(top, line);
  fs.rmSync(path.join(project, "Early.txt"));
  // Read as a file, with another task in front in between.
  await app.click(".in-changes .file .link", "long.txt");
  await app.see(".source", "line 199");
  // The changes were scrolled to reach its name: they are left at another place.
  await app.key("D", 2 + 8);
  await app.see(".lines tr", "line 199");
  await scroll(1200);
  line = await app.run(top);
  assert.match(line, /line \d\d/);
  await app.click(".tab [role=tab]", "long.txt");
  await app.see(".source", "line 199");
  await scroll(900);
  await app.is(top, "900");
  await app.key("n", 2);
  await app.gone(".review");
  await app.click("nav .row", "which place");
  await app.see(".source", "line 199");
  await app.is(top, "900");
  await app.key("D", 2 + 8);
  await app.is(top, line);
  // What the user is led to goes before what was left.
  await scroll(0);
  await app.click("header .aside[aria-pressed=true]");
  await app.gone(".review");
  await app.click("header .aside");
  await app.see(".lines tr", "line 199");
  assert.equal(await app.run(top), "the beginning");
  fs.rmSync(path.join(project, "a.txt"));
  fs.rmSync(path.join(project, "long.txt"));
});

test("files go back only after a yes, and can be brought again once", async () => {
  await start("which undo");
  await app.see(".end");
  await app.key("D", 2 + 8);
  await app.see(".sub button.name"); // the snapshot is made, and what the task changed is known
  put("src/cart.mjs", "export const total = () => 0;\n");
  put("src/more.mjs", "1\n");
  fs.rmSync(path.join(project, "old.txt"));
  await app.tab("文件");
  await app.tab("改动");
  await app.see(".sub .name", "这个任务的改动");
  await app.see(".file .base", "more.mjs");
  await app.click(".deal .plain", "全部撤销");
  await app.see(".sure h2", "撤销 3 个文件的改动？");
  await app.see(".sure p", "这些文件会恢复到任务开始前，其中 1 个新文件会删除。");
  await app.key("Enter"); // the way out has the focus
  await app.gone(".sure");
  assert.equal(read("src/more.mjs"), "1\n");

  // One file, by the button in its row.
  await app.click(".file:has([title='src/more.mjs']) .back");
  await app.see(".sure p", "src/more.mjs 是新文件，会删除。");
  await app.click(".sure .main", "撤销");
  await app.see(".deal .gone", "已撤销 1 个文件");
  await app.gone(".file .base", "more.mjs");
  assert.equal(fs.existsSync(path.join(project, "src/more.mjs")), false);
  assert.equal(read("src/cart.mjs"), "export const total = () => 0;\n");

  // Something else writes between the look and the yes.
  await app.click(".deal .plain", "全部撤销");
  await app.see(".sure h2", "撤销 2 个文件的改动？");
  put("src/cart.mjs", "export const total = () => 1;\n");
  await app.click(".sure .main", "撤销");
  await app.see(".deal .trouble", "文件刚有更新，已显示最新改动");
  await app.see(".lines tr", "=> 1;");
  assert.equal(fs.existsSync(path.join(project, "old.txt")), false);

  await app.click(".deal .plain", "全部撤销");
  await app.click(".sure .main", "撤销");
  await app.see(".deal .gone", "已撤销 2 个文件");
  await app.see(".files .none", "没有改动");
  assert.deepEqual([read("src/cart.mjs"), read("old.txt")], [first, "one\ntwo\n"]);
  await app.click(".deal .gone button", "恢复");
  await app.see(".file .base", "old.txt");
  await app.gone(".deal .gone");
  assert.equal(read("src/cart.mjs"), "export const total = () => 1;\n");
  assert.equal(fs.existsSync(path.join(project, "old.txt")), false);
});

test("while a task works in the project its files are left alone", async () => {
  await app.see(".deal .plain", "全部撤销");
  await app.see(".file .back");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.gone(".deal");
  await app.gone(".file .back");
  await app.key("Escape");
  await app.see(".note", "已停止");
  await app.see(".deal .plain", "全部撤销");
});

test("the changes in view are committed with a message, and a hook that says no is heard", async () => {
  const git = (...args) => execFileSync("git", args, { cwd: project, encoding: "utf8" });
  git("config", "user.name", "t");
  git("config", "user.email", "t@example.com");
  git("config", "core.hooksPath", ".git/hooks");
  const hook = path.join(project, ".git/hooks/pre-commit");
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, "#!/bin/sh\necho 'cart.mjs: no tests' >&2\nexit 1\n", { mode: 0o755 });
  const before = git("rev-parse", "HEAD");

  await app.click(".deal .main", "提交…");
  await app.see(".committing .to", "提交到 main");
  await app.is("document.activeElement.matches('.committing textarea')", true);
  await app.key("Enter"); // nothing written: nothing happens
  await app.call("Input.insertText", { text: "合计改好了" });
  await app.key("Escape");
  await app.gone(".committing");
  assert.equal(git("rev-parse", "HEAD"), before);

  await app.click(".deal .main", "提交…"); // what was written is still there
  await app.is("document.querySelector('.committing textarea')?.value === '合计改好了'", true);
  await app.click(".deal .main", "提交");
  await app.see(".committing .trouble", "提交前检查未通过");
  await app.see(".committing pre", "cart.mjs: no tests");
  assert.equal(git("rev-parse", "HEAD"), before);

  fs.rmSync(hook);
  await app.click(".deal .main", "提交");
  await app.see(".deal .gone", "已提交到 main");
  await app.gone(".committing");
  await app.gone(".deal .main");
  assert.equal(git("log", "-1", "--format=%s").trim(), "合计改好了");
  assert.equal(git("show", "--name-status", "--format=", "HEAD"), "D\told.txt\nM\tsrc/cart.mjs\n");
  assert.equal(git("status", "--porcelain"), "?? new.txt\n"); // it was there before the task
});

test("changes that git can't read are not told as none: its words are there, and it is asked again", async () => {
  const index = path.join(project, ".git/index");
  const good = fs.readFileSync(index);
  fs.writeFileSync(index, "no index at all, but long enough to be one");
  try {
    await app.key("D", 2 + 8);
    await app.gone(".review");
    await app.key("D", 2 + 8);
    await app.see(".review .failure", "读不到改动");
    await app.gone(".review .none");
    await app.gone(".say .trouble");
    await app.click(".review .failure .words", "详情");
    await app.see(".review .original", "index");
  } finally {
    // On Windows a file can't be written while git reads it.
    await app.until("git to let go of its index", () => {
      try {
        fs.writeFileSync(index, good);
        return true;
      } catch (e) {
        if (e.code !== "EBUSY") throw e;
      }
    });
  }
  await app.click(".review .remedies button", "重试");
  await app.gone(".review .failure");
  await app.see(".review .file, .review .none");
});

test("the count in the title bar leads to the changes whatever the pane shows, and closes them", async () => {
  await app.tab("文件");
  await app.is("document.querySelector('header .changes').getAttribute('aria-pressed')", "false");
  await app.click("header .changes");
  await app.see(".sub button.name");
  await app.is("document.querySelector('header .changes').getAttribute('aria-pressed')", "true");
  await app.click("header .changes");
  await app.gone(".review");
  await app.click("header .changes");
  await app.see(".sub button.name");
});

test("among many changed files one finds the one to read by its name", async () => {
  for (let i = 10; i < 34; i++) put(`many/part ${i}/index.txt`, `${i}\n`.repeat(30));
  await app.click(".sub button.name");
  await app.click(".menu .entry", "全部未提交的改动");
  await app.see(".sub", "25 个文件");
  await app.is("document.querySelectorAll('.file > .head > [aria-expanded=true]').length", 0);
  await app.click(".sub .pick:not(.name)", "25 个文件");
  await app.is("document.activeElement.getAttribute('aria-label')", "搜索文件");
  await app.call("Input.insertText", { text: "many 27" });
  await app.is("document.querySelectorAll('.changed .entry').length", 1);
  await app.key("Enter");
  await app.gone(".changed");
  const open = "[...document.querySelectorAll('.file')].filter(f => f.querySelector('.head > [aria-expanded=true]'))";
  await app.is(`${open}.map(f => f.querySelector('.dir').textContent).join()`, "many/part 27");
  await app.is(
    `(() => { const [f] = ${open}; const r = f.getBoundingClientRect(); const all = f.closest('.scroll').getBoundingClientRect();
      return r.top >= all.top - 1 && r.top < all.bottom - 100; })()`,
    true,
  );
  await app.click(".sub .pick:not(.name)");
  await app.is("document.activeElement.getAttribute('aria-label')", "搜索文件");
  await app.call("Input.insertText", { text: "nowhere" });
  await app.see(".changed .hint", "没有结果");
  await app.key("Escape");
  await app.gone(".changed");
  await app.see(".review");
});

test("more new files than are listed are counted all the same, and a commit says that it leaves them out", async () => {
  for (let i = 0; i < 205; i++) put(`crowd/${i}.txt`, "x\n");
  await app.key("D", 2 + 8);
  await app.gone(".review");
  await app.key("D", 2 + 8);
  await app.see(".sub", "230 个文件");
  await app.see(".files .none", "个新文件没有显示");
  const others = 230 - (await app.run("document.querySelectorAll('.review .file').length"));
  assert.ok(others > 0);
  await app.see(".files .none", `还有 ${others} 个新文件没有显示`);
  await app.click(".deal .main", "提交…");
  await app.see(".committing", `还有 ${others} 个新文件没有显示，不会提交`);
  await app.click(".deal .plain", "取消");
});
