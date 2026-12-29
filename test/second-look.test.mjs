// The changes are read by another agent, and what it finds stands on their lines.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { findingsIn, lineOf, questionOf } from "../src/ui/review/findings.ts";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const change = (path, diff, more = {}) => ({ path, id: path, was: true, is: true, diff, added: 1, removed: 0, ...more });
const cart = change("src/cart.ts", "@@ -3,3 +3,3 @@\n a\n-old\n+new\n b\n@@ -90,1 +90,1 @@\n far\n");

test("the question holds the lines with their numbers, and names the files that do not fit", () => {
  const big = change("big.txt", `@@ -0,0 +1,1 @@\n+${"x".repeat(200_001)}\n`, { was: false });
  const question = questionOf([big, cart], ["sum it up"], "en");
  assert.match(question, /### src\/cart\.ts\n…\n3\t {2}a\n\t- old\n4\t\+ new\n5\t {2}b\n…\n90\t {2}far/);
  assert.match(question, /too long to show\. Read them:\n- big\.txt/);
  assert.match(question, /> sum it up/);
  assert.match(question, /in English/);
});

test("findings are taken out of any answer that has them, and others are none", () => {
  const one = { path: "a.ts", line: 3, comment: "breaks" };
  assert.deepEqual(findingsIn(`I looked at [this].\n\`\`\`json\n${JSON.stringify([one], null, 1)}\n\`\`\``), [one]);
  assert.deepEqual(findingsIn("[]"), []);
  assert.deepEqual(findingsIn(JSON.stringify([{ ...one, path: ".\\src\\a.ts" }, { path: "b" }, null])), [{ ...one, path: "src/a.ts" }]);
  for (const answer of ["", "Looks good.", '[{"path": "a.ts"', '[{"file": "a.ts"}]']) assert.equal(findingsIn(answer), null, answer);
});

test("a finding stands on its line, else on the nearest with the place in its words", () => {
  const at = (path, line) => lineOf({ path, line, comment: "no" }, [change("pic.png", ""), cart]);
  assert.deepEqual(at("src/cart.ts", 4), { path: "src/cart.ts", kind: "add", line: 4, text: "new", words: "no" });
  assert.deepEqual(at("src/cart.ts", 80), { path: "src/cart.ts", kind: "same", line: 90, text: "far", words: "src/cart.ts:80 no" });
  assert.equal(at("src/other.ts", 7).words, "src/other.ts:7 no");
  assert.equal(at("src/other.ts", 7).path, "src/cart.ts");
});

const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "looked-")));
const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: project });
const put = (text) => fs.writeFileSync(path.join(project, "list.txt"), text);
git("init", "-q");
put("first\nsecond\n");
git("add", ".");
git("commit", "-qm", "first");
const app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "light" } });
after(async () => {
  await app.close();
  clean(project);
});
/** Another state of the file, as the pane shows it. */
const now = async (text, seen) => {
  put(text);
  if (await app.run("!!document.querySelector('.review')")) await app.key("d", 10);
  await app.key("d", 10);
  await app.see(".lines tr", seen);
};

test("what it finds are comments, which go out to the task or are ignored", async () => {
  await app.see(".where");
  put("first\nBUG empty list\nBUG no end\n");
  await app.key("d", 10);
  await app.see(".lines tr", "no end");
  const listed = await app.run("document.querySelectorAll('nav .line').length");
  await app.click(".deal .plain", "审查");
  await app.see(".deal .found-count", "发现 2 处问题");
  await app.see(".comment.reviewed .words", "empty list");
  assert.equal(await app.run("document.querySelectorAll('nav .line').length"), listed, "it is no task");
  await app.click(".deal .found-count");
  await app.is("document.activeElement.textContent", "empty list");
  await app.click(".deal .found-count");
  await app.is("document.activeElement.textContent", "no end");
  await app.click(".deal .plain", "忽略");
  await app.gone(".comment");
  await app.see(".deal .main", "提交…");

  await app.click(".deal .plain", "审查");
  await app.see(".comment.reviewed .words", "no end");
  await app.run("[...document.querySelectorAll('.comment.reviewed')].at(-1).querySelector('.round').click()");
  await app.click(".deal .main", "发送 1 条评论");
  await app.see(".mine", "empty list");
  await app.gone(".comment");
  // While a task works in the folder, its changes are not to be read yet.
  await app.gone(".deal .plain", "审查");
  await app.run("document.querySelector('.send').click()");
  await app.gone(".send .square");
});

test("beside the changes stands how the tests of the task went, and that files changed after them", async () => {
  put("first\nfifth\n");
  await app.key("n", 2);
  await app.see(".where");
  await app.type("fix it");
  await app.key("Enter");
  await app.click(".ask .main", "允许");
  await app.see(".end");
  await now("first\nfifth\n", "fifth");
  await app.see(".deal .trouble", "测试未通过");
  await app.is("document.querySelector('.deal .trouble').title", "npm test");
  await app.type("rewrite in list.txt");
  await app.key("Enter");
  await app.click(".ask .main", "允许");
  await app.see(".deal .doing", "改动后未测试");
});

test("nothing found is said until something changes; a look can be stopped, and can fail", async () => {
  await app.key("n", 2);
  await app.see(".where");
  await now("first\nthird\n", "third");
  await app.click(".deal .plain", "审查");
  await app.see(".deal .doing", "审查没有发现问题");
  await app.gone(".deal .plain", "审查");
  await now("first\nHOLD\n", "HOLD");
  await app.gone(".deal .doing");
  await app.click(".deal .plain", "审查");
  await app.see(".deal .doing", "正在审查，读取 list.txt");
  await app.click(".deal .doing button", "停止");
  await app.gone(".deal .doing");
  await now("first\nGARBLE\n", "GARBLE");
  await app.click(".deal .plain", "审查");
  await app.see(".deal .trouble", "审查没有给出结果");
  await app.see(".deal .plain", "审查");
});
