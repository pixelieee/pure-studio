// What the user does with the changes in the pane, in the real window and a real repository.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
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
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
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
  await app.gone(".deal");
  await app.is("document.querySelector('.mark-line.seen')", null);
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
  await app.key("ArrowUp");
  await app.key("ArrowUp");
  await app.is("document.activeElement.getAttribute('aria-label')", "第 2 行，写评论");
  await app.click(".mark-line:focus");
  await app.see(".comment textarea:focus");
  await app.key("Escape");
  await app.gone(".comment textarea");
  await app.is("document.activeElement.getAttribute('aria-label')", "第 2 行，写评论");
  await app.is("document.querySelectorAll('.comment').length", 1);

  // Half written, it is still there after another tab; and the line has moved meanwhile. The pane shows the changes of
  // the task now, in which the line is not a new one.
  await app.click(".comment .words");
  await app.see(".comment textarea:focus");
  await write("要返回 0");
  await app.click(".tabs button", "文件");
  await app.see(".leaf");
  put("src/cart.mjs", "// 购物车\nexport function total(items) {\n  return items.reduce((n, i) => n + i.price, 0);\n}\n");
  await app.click(".tabs button", "改动");
  await app.see(".lines tr", "购物车");
  await app.is("document.querySelector('.comment textarea').value", "空的时候呢？要返回 0");
  await app.is("document.querySelector('.noted').previousElementSibling.textContent.includes('items.reduce')", true);
  await app.gone(".deal");
  await app.key("Enter");

  // The task runs: the message box keeps its words, and the comments go to the task at once.
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.type("还没写完");
  await app.click(".deal .main", "发送 1 条评论");
  await app.gone(".comment");
  await app.gone(".deal");
  await app.see(".mine .about", "cart.mjs:3return items.reduce((n, i) => n + i.price, 0);");
  await app.see(".mine", "空的时候呢？要返回 0");
  await app.see(".reply", "还在跑测试");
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
  await app.see(".deal");
  put("src/cart.mjs", first);
  await app.see(".sub button.name"); // what the task changed is known
  await app.click(".tabs button", "文件");
  await app.click(".tabs button", "改动");
  await app.see(".sub .name", "这个任务的改动");
  await app.see(".file .was", "购物车");
  await app.is("document.querySelectorAll('.file').length", 1);
  await app.see(".deal .main", "发送 1 条评论");
  await app.click(".comment [aria-label=删除评论]");
  await app.gone(".comment");
  await app.gone(".deal");
  await app.see(".files .none", "没有改动");
});
