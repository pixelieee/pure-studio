// The user changes files elsewhere, while the window shows what the agent changed: what it says is true of the files as they are.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "by-hand-")));
const project = path.join(home, "shop");
fs.mkdirSync(project);
const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project });
const put = (text, name = "pay.mjs") => fs.writeFileSync(path.join(project, name), text);
git("init", "-q");
put("export const due = 1;\n");
put("one\n", "other.txt");
git("add", ".");
git("commit", "-qm", "first");
const app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "light" } });
after(async () => {
  await app.close();
  clean(home);
});
/** Close the changes and open them, which reads them. */
const reopen = async (seen) => {
  await app.key("d", 10);
  await app.gone(".review");
  await app.key("d", 10);
  await app.see(".lines tr", seen);
};

test("tests that passed say nothing any more once a file was changed by hand, until it is as it was", async () => {
  await app.see(".where");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".end");
  put("export const due = 2;\n");
  await app.type("tests pass");
  await app.key("Enter");
  await app.see(".prose", "测试都过了");
  await app.gone(".send .square");
  await app.key("d", 10);
  await app.see(".deal .doing", "测试通过");
  put("export const due = broken(;\n");
  await reopen("broken(");
  await app.gone(".deal .doing");
  await app.see(".deal .main", "提交…");
  put("export const due = 2;\n");
  await reopen("due = 2");
  await app.see(".deal .doing", "测试通过");
  // One that was not among the changes counts as well.
  put("two\n", "other.txt");
  await reopen("two");
  await app.gone(".deal .doing");
  put("one\n", "other.txt");
  await reopen("due = 2");
  await app.see(".deal .doing", "测试通过");
});

test("the end of another task in the project reads the changes in front again", async () => {
  const go = path.join(home, "go");
  await app.key("n", 2);
  await app.type(`until ${go}`);
  await app.key("Enter");
  await app.see(".send .square");
  await app.click("nav .line", "which one");
  await app.see(".mine", "tests pass");
  if (!(await app.run("!!document.querySelector('.review')"))) await app.key("d", 10);
  // While something works in the project nothing is said of its tests.
  await app.see(".lines tr", "due = 2");
  await app.gone(".deal .doing");
  put("export const due = 3;\n");
  fs.writeFileSync(go, "");
  await app.see(".deal .main", "提交…");
  await app.see(".lines tr", "due = 3");
  assert.equal(await app.run("document.querySelector('.deal .doing')"), null);
});

/** The user comes back to the window from another program. */
const comeBack = () => app.run("dispatchEvent(new Event('focus'))");

test("who comes back to the window sees the files as they are, and what the tests said is gone", async () => {
  await app.type("tests pass");
  await app.key("Enter");
  await app.see(".deal .doing", "测试通过");
  put("export const due = 4;\n");
  await comeBack();
  await app.see(".lines tr", "due = 4");
  await app.gone(".deal .doing");
  // Again, now that nothing else reads: the end of the task did, too.
  put("export const due = 3;\n");
  await comeBack();
  await app.see(".lines tr", "due = 3");
  await app.see(".deal .doing", "测试通过");
});

test("the line that is read stays where it is when other lines come in above it", async () => {
  const lines = (from) => Array.from({ length: 200 - from }, (_, i) => `export const n${i + from} = 1;\n`).join("");
  put(lines(40));
  await comeBack();
  await app.see(".lines tr", "n199 ");
  const line = "[...document.querySelectorAll('.lines tr')].find((r) => r.textContent.includes('n120 '))";
  await app.run(`${line}.scrollIntoView({ block: "start" })`);
  const top = `Math.round(${line}.getBoundingClientRect().top)`;
  const before = await app.run(top);
  put(lines(0));
  put("one more\n", "early.txt");
  await comeBack();
  await app.see(".file .head", "early.txt");
  await app.see(".lines tr", "n3 ");
  assert.equal(await app.run(top), before);
});
