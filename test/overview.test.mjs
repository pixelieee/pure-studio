// The overview of a task: what is on its card, what is not, and where a click leads.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

const card = ".overview:popover-open";
const parts = `[...document.querySelectorAll('${card} h2')].map(h => h.textContent).join()`;
const put = (name, text) => fs.writeFileSync(path.join(project, name), text);

test("outside of a repository there is only the place, with what the agent reads and is connected to", async () => {
  await start("which place");
  await app.see(".end");
  await app.click("header .glance");
  await app.see(`${card} .fact`, path.basename(project));
  await app.is(`document.querySelector('${card}').offsetWidth`, 320);
  await app.see(`${card} .fact`, "指令文件");
  await app.see(`${card} .fact`, "MCP 服务器已连接");
  await app.key("O", 2 + 8);
  await app.gone(card);
  await app.key("O", 2 + 8);
  await app.is(parts, "环境");
  await app.click(`${card} .fact button`, "指令文件");
  await app.see("nav .row[aria-current=true]", "指令文件");
  await app.key("Escape");
});

test("a file that the task wrote is there without a repository too, and no more once it is deleted", async () => {
  put("notes.md", "a\n");
  await start("rewrite in notes.md");
  await app.click(".ask button", "允许一次");
  await app.see(".end");
  await app.click("header .glance");
  await app.see(`${card} .fact button`, "notes.md");
  await app.is(parts, "环境,产出");
  await app.key("Escape");
  await app.gone(card);
  fs.rmSync(path.join(project, "notes.md"));
  await app.click("header .glance");
  await app.see(`${card} .fact`, "指令文件");
  await app.is(parts, "环境");
  await app.key("Escape");
});

test("what the task made comes first, five of it, and opens as a tab; its changes are one row", async () => {
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project });
  put(".gitignore", "store\nmark\n");
  put("old.txt", "a\n");
  git("init", "-q", "-b", "main");
  git("add", ".");
  git("commit", "-qm", "a");
  await start("which made");
  await app.see(".end");
  put("old.txt", "b\n");
  for (const n of [1, 2, 3, 4, 5]) put(`new${n}.txt`, `${n}\n`);
  await app.type("which more");
  await app.key("Enter");
  await app.see(".end");
  await app.click("header .glance");
  await app.see(`${card} .fact`, "main");
  await app.is(parts, "环境,产出,改动");
  const made = `[...document.querySelectorAll('${card} section:nth-of-type(2) .cut')].map(e => e.textContent).join()`;
  await app.is(made, "new1.txt,new2.txt,new3.txt,new4.txt,new5.txt");
  await app.click(`${card} .further`, "再显示 1 个");
  await app.is(made, "new1.txt,new2.txt,new3.txt,new4.txt,new5.txt,old.txt");
  await app.see(`${card} .fact`, "6 个文件+6−1");
  await app.click(`${card} .fact button`, "new2.txt");
  await app.gone(card);
  await app.see(".tab[data-on]", "new2.txt");
  await app.click("header .glance");
  await app.click(`${card} .fact button`, "6 个文件");
  await app.see(".tab[data-on]", "改动");
  await app.see(".sub .name", "这个任务的改动");
});

test("a picture that the task made is its own sign", async () => {
  await start("which picture");
  await app.see(".end");
  const dot = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  fs.writeFileSync(path.join(project, "dot.png"), Buffer.from(dot, "base64"));
  put("beside.txt", "x\n");
  await app.type("which more");
  await app.key("Enter");
  await app.see(".end");
  await app.click("header .glance");
  await app.see(`${card} .fact:has(.tiny)`, "dot.png");
  await app.key("Escape");
});

test("the folder and the branch open menus: the page of the repository, and another branch, which the card shows then", async () => {
  const git = (...args) => execFileSync("git", args, { cwd: project });
  git("remote", "add", "origin", "https://github.com/some/thing.git");
  git("branch", "second");
  await start("which branch");
  await app.see(".end");
  await app.click("header .glance");
  await app.click(`${card} .fact button`, path.basename(project));
  const menu = `${card} .menu:popover-open`;
  for (const does of ["打开文件夹", "在终端中打开", "在 GitHub 上打开", "复制路径"]) await app.see(`${menu} .entry`, does);
  await app.click(`${menu} .entry`, "复制路径");
  await app.see(".copied", "已复制");
  await app.gone(card);
  await app.click("header .glance");
  await app.click(`${card} .fact button`, "main");
  await app.see(`${menu} .entry`, "复制分支名");
  await app.click(`${menu} .entry`, "second");
  await app.gone(menu);
  await app.see(`${card} .fact`, "second");
  assert.equal(String(git("rev-parse", "--abbrev-ref", "HEAD")).trim(), "second");
  await app.key("Escape");
});

test("what runs is there with its time and an end of its own, and Escape closes the card but stops nothing", async () => {
  await start("swarm it");
  await app.see(".ask");
  await app.click("header .glance");
  await app.see(`${card} .fact`, "test-fixes");
  const running = `[...document.querySelectorAll('${card} .halts')].map(e => e.ariaLabel).join()`;
  await app.is(running, "停止 test-fixes,停止 review");
  await app.key("Escape");
  await app.gone(card);
  await app.see(".ask");
  await app.click("header .glance");
  // Where the agent refuses, it says so, and nothing looks stopped.
  await app.click(`${card} .halts[aria-label='停止 review']`);
  await app.see(".trouble", "swarm mode is off");
  await app.is(running, "停止 test-fixes,停止 review");
  await app.key("Escape");
  await app.key("n", 2);
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.see(".swarm");
  await app.type("swarm it");
  await app.key("Enter");
  await app.see(".ask");
  await app.click("header .glance");
  await app.click(`${card} .halts[aria-label='停止 review']`);
  await app.is(running, "停止 test-fixes");
  // What it has made so far is there before its turn is over.
  await app.key("Escape");
  put("early.txt", "x\n");
  await app.click("header .glance");
  await app.see(`${card} .fact`, "early.txt");
  await app.click(`${card} .fact button`, "test-fixes");
  await app.see("header", "swarm it/test-fixes");
  assert.equal(await app.run("document.querySelectorAll('.overview .fact').length"), 0, "a closed card draws nothing");
});

test("with more than one thing running there is an end for all of it", async () => {
  await app.key("n", 2);
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.see(".swarm");
  await start("swarm it");
  await app.see(".ask");
  await app.click("header .glance");
  await app.is(`[...document.querySelectorAll('${card} .halts')].map((b) => b.ariaLabel).join()`, "停止 test-fixes,停止 review");
  await app.click(`${card} h2 button`, "全部停止");
  await app.gone(`${card} .halts`);
  await app.gone(`${card} h2 button`);
  await app.key("Escape");
});

test("where there is room it is a column beside the conversation, for every task, and a card again beside an open pane", async () => {
  const size = (width) => app.call("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const box = (of) =>
    app.run(`(({ left, right, width }) => ({ left, right, width }))(document.querySelector('${of}').getBoundingClientRect())`);
  const column = ".overview.beside";
  await app.gone(card);
  await size(1700);
  const before = await box(".front");
  await app.click("header .glance");
  await app.see(`${column} .fact`, path.basename(project));
  await app.is(`document.querySelector('${column}').getBoundingClientRect().right`, (await box(".desk")).right);
  await app.is("document.querySelector('.front').getBoundingClientRect().width", before.width - 300);
  await app.gone(card);
  // A click into the conversation closes a card, and not a column.
  await app.click("header .aside");
  await app.gone(column);
  await app.click("header .glance");
  await app.see(`${card} .fact`, path.basename(project));
  assert.ok((await box(card)).right <= (await box(".desk")).right);
  await app.key("Escape");
  await app.gone(card);
  await app.click("header .aside");
  await app.see(`${column} .fact`, path.basename(project));
  await app.key("n", 2);
  await start("which place");
  await app.see(`${column} .fact`, path.basename(project));
  // In a window without the room for both it makes way, and is a card.
  await size(1100);
  await app.gone(column);
  await size(1700);
  await app.see(`${column} .fact`, path.basename(project));
  await app.key("O", 2 + 8);
  await app.gone(column);
  assert.equal(app.settings().glance, false);
});
