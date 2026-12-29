// What pure remembers: the page of the settings, and what the agent would remember, which only a click writes down.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fullness, linesOf, saidIn } from "../src/ui/memory/lines.ts";
import { changedBy, proposed, waitingOf } from "../src/ui/memory/proposed.ts";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

test("a line is read without its marks, and what the user wrote by hand stays as it is", () => {
  assert.deepEqual(saidIn("- 2026-12-01: port 4000"), { text: "port 4000", day: "2026-12-01" });
  assert.deepEqual(saidIn("* port 4000 "), { text: "port 4000", day: "" });
  assert.deepEqual(saidIn("# About -1"), { text: "# About -1", day: "" });
  assert.deepEqual(linesOf("a\r\n\r\n- \n  - 2026-12-01: b\n"), ["a", "  - 2026-12-01: b"]);
});

test("how full a file is counts only when it is nearly so", () => {
  assert.equal(fullness(3276, 4096), 0);
  assert.equal(fullness(3277, 4096), 80);
  assert.equal(fullness(5000, 4096), 122);
});

test("only what the last turn suggested is asked about, while it waits", () => {
  const call = (id, what, tool = "remember") => ({ kind: "steps", id, steps: [{ tool, what }] });
  const end = (id) => ({ kind: "end", id });
  const items = [
    call(1, "old"),
    end(2),
    { kind: "user", id: 3, text: "x" },
    call(4, "a\n b"),
    call(5, "c", "read"),
    call(6, "gone"),
    end(7),
  ];
  assert.deepEqual(proposed(items), ["a\n b", "gone"]);
  assert.deepEqual(proposed([...items, { kind: "user", id: 8, text: "y" }, end(9)]), []);
  const waits = ["old", "a b", "c"].map((text, id) => ({ id, text, level: "project", outside: [] }));
  assert.deepEqual(
    waitingOf(proposed(items), waits).map((s) => s.text),
    ["a b"],
  );
});

test("what the agent changed by itself is told only by the turn that did it", () => {
  const line = (text) => ({ level: "project", line: `- 2026-12-28: ${text}` });
  const how = (texts, ...saved) => changedBy(texts, saved).map((c) => `${c.n} ${c.how} ${c.text}`);
  const port = (n, fresh, old) => ({ n, ...(fresh ? { added: line(fresh) } : {}), ...(old ? { removed: line(old) } : {}) });
  assert.deepEqual(how(["port  5000"], port(3, "port 5000")), ["3 已记住 port 5000"]);
  assert.deepEqual(how(["port 5000"], port(1, "port 5000", "port 4000")), ["1 已更新记忆 port 5000"]);
  assert.deepEqual(how(["port 4000"], port(1, "", "port 4000")), ["1 已删除记忆 port 4000"]);
  assert.deepEqual(how(["port 4000"], port(1, "port 5000")), []);
  assert.deepEqual(how(["port 4000"]), []);
  assert.deepEqual(changedBy(["port 4000"], undefined), [], "a pure that tells nothing of it");
  assert.deepEqual(how(["a", "c"], port(1, "a"), port(2, "b"), port(3, "c")), ["1 已记住 a", "3 已记住 c"], "two in one turn");
  assert.deepEqual(how(["a"], port(1, "a"), port(4, "", "a")), ["4 已删除记忆 a"], "the latest change of that line");
});

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "memory-"));
const project = path.join(home, "shop");
const file = path.join(home, "memory.json");
const kept = () => JSON.parse(fs.readFileSync(file, "utf8"));
const PROJECT = "# Notes\n- 2026-01-02: port 4000\nby hand\n- 2026-01-03: use tabs\n";
let app;
before(async () => {
  fs.mkdirSync(project);
  const suggestions = [
    { id: 1, level: "project", text: "run the tests first", time: 1, outside: [] },
    { id: 2, level: "project", text: "drink more", time: 2, outside: ["docs.example.com", "mcp:wiki"] },
  ];
  fs.writeFileSync(file, JSON.stringify({ project: PROJECT, suggestions, last: 2 }));
  app = await openApp({ agent, env: { FAKE_MEMORY: file }, settings: { projects: [project], lang: "zh", theme: "light" } });
});
after(async () => {
  await app.close();
  clean(home);
});
const page = async () => {
  await app.key(",", 2);
  await app.click("nav .row", "记忆");
};
/** What stands in a group of the page, by its title. */
const rows = (title = "这个项目") =>
  `[...document.querySelectorAll(".page section")].find((s) => s.querySelector("h2").textContent.startsWith("${title}")).innerText.split("\\n").filter(Boolean).slice(1)`;
/** Take a line of the project out, with the x at its end. */
const remove = async (text) => {
  await app.see(".page section:last-of-type .remembered", text);
  const lines = "[...document.querySelectorAll('.page section:last-of-type .remembered')]";
  const nth = await app.run(`${lines}.findIndex((r) => r.textContent.includes(${JSON.stringify(text)})) + 1`);
  await app.click(`.page section:last-of-type .remembered:nth-child(${nth}) button`);
};

test("the page: what waits comes first, for whom is the user's choice, and the count goes down", async () => {
  await page();
  await app.is("document.querySelector('nav [aria-current=true] .wait').textContent", "2");
  await app.is("[...document.querySelectorAll('.page h2')].map((h) => h.firstChild.textContent)", ["建议", "对所有项目", "这个项目"]);
  await app.see(".suggested", "这次对话读过外部内容 · docs.example.com · wiki");
  await app.click(".suggested .pick", "这个项目");
  await app.click(".suggested .entry", "所有项目");
  await app.click(".suggested .yes", "记住");
  await app.gone(".suggested", "run the tests first");
  await app.is(rows("对所有项目"), ["run the tests first"]);
  assert.match(kept().global, /^- \d{4}-\d\d-\d\d: run the tests first\n$/);
  await app.click(".suggested button", "不用");
  await app.gone(".suggested");
  await app.gone(".page h2", "建议");
  await app.gone("nav [aria-current=true] .wait");
  assert.deepEqual([kept().suggestions, kept().project], [[], PROJECT]);
});

test("a line is added, and one that is there already is refused in words", async () => {
  await app.is(rows(), ["# Notes", "port 4000", "by hand", "use tabs"]);
  await app.click(".page section:last-of-type .add-name input");
  const write = (text) => app.call("Input.insertText", { text });
  await write("no semicolons");
  await app.key("Enter");
  await app.is(rows(), ["# Notes", "port 4000", "by hand", "use tabs", "no semicolons"]);
  await write("no semicolons");
  await app.key("Enter");
  await app.see(".add-name .bad", "已有相同的记忆");
  await app.key("Escape");
  await app.is("[...document.querySelectorAll('.add-name input')].map((i) => i.value)", ["", ""]);
  await app.see("h1", "记忆");
});

test("a line that is taken out can be put back as it was, where it was", async () => {
  await remove("no semicolons");
  await app.gone(".remembered", "no semicolons");
  await remove("by hand");
  await app.is(rows(), ["# Notes", "port 4000", "use tabs"]);
  await app.see(".prefs nav .gone", "已移除 · by hand");
  await app.click(".prefs nav .gone button", "撤销");
  await app.is(rows(), ["# Notes", "port 4000", "by hand", "use tabs"]);
  assert.equal(kept().project, PROJECT);
  // A pure that can't do that writes it down again.
  fs.writeFileSync(file, JSON.stringify({ ...kept(), plain: true }));
  await remove("port 4000");
  await app.is(rows(), ["# Notes", "by hand", "use tabs"]);
  await app.click(".prefs nav .gone button", "撤销");
  await app.is(rows(), ["# Notes", "by hand", "use tabs", "port 4000"]);
});

test("how full a file is stands beside its title once that matters", async () => {
  await app.is("document.querySelector('.page h2 .hint')", null);
  const fill = (n) => fs.writeFileSync(file, JSON.stringify({ project: `${"x".repeat(99)}\n`.repeat(n) }));
  for (const [n, said] of [
    [38, "已用 93%"],
    [50, "超出上限，后面的不会用到"],
  ]) {
    fill(n);
    await app.key("Escape");
    await page();
    await app.see(".page h2 .hint", said);
  }
  fs.writeFileSync(file, "{}");
  await app.key("Escape");
});

test("in a conversation: a suggestion is asked about under the answer, and only the click writes it down", async () => {
  await app.see(".pick", "fake-1");
  await app.type("记住 网页 port 5000");
  await app.key("Enter");
  // An ordinary message, and no work of the agent.
  await app.see(".mine", "记住 网页 port 5000");
  await app.see(".suggested", "网页 port 5000这次对话读过外部内容 · docs.example.com · wiki");
  await app.is("document.querySelectorAll('.step').length", 0);
  assert.equal(kept().project, "");
  await app.click(".suggested .yes", "记住");
  await app.gone(".suggested");
  assert.match(kept().project, /: 网页 port 5000\n$/);
  await app.click("nav .gone button", "撤销");
  await app.until("the line to be out again", () => kept().project === "");
  await app.gone("nav .gone");
});

test("in a conversation: it leaves with the next message, and goes on waiting in the settings", async () => {
  await app.type("记住 所有项目 short answers");
  await app.key("Enter");
  await app.see(".suggested .pick", "所有项目");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".prose", "fake-1");
  await app.gone(".suggested");
  // The overview tells that something waits, and leads there.
  await app.click("header .glance");
  await app.click(".overview .fact button", "记忆1 条待确认");
  await app.see(".page .suggested", "short answers");
  assert.deepEqual([kept().global, kept().project], ["", ""]);
});

test("in a conversation: what the agent remembered by itself stands under the answer, and can be taken back", async () => {
  await app.key("Escape");
  fs.writeFileSync(file, "{}");
  const say = async (text) => {
    await app.type(text);
    await app.key("Enter");
  };
  await say("自己记 port 5000");
  await app.see(".proposed .suggested", "已记住port 5000");
  assert.match(kept().project, /: port 5000\n$/);
  await say("自己记 port 5001；port 5000");
  await app.see(".proposed .suggested", "已更新记忆port 5001");
  await app.click(".suggested button", "撤销");
  await app.see(".proposed .suggested", "已撤销");
  await app.gone(".proposed button");
  await app.until("the old line to be back", () => /: port 5000\n$/.test(kept().project));
  await say("自己记 ；port 5000");
  await app.see(".proposed .suggested", "已删除记忆port 5000");
  await say("which one");
  await app.gone(".proposed");
  // Several in one turn: each has its own way back.
  await say("自己记 one｜two｜three");
  await app.until(
    "all three to be told",
    async () => (await app.run("document.querySelectorAll('.proposed .suggested button').length")) === 3,
  );
  await app.click(".suggested:nth-child(2) button", "撤销");
  await app.until(
    "the second to be taken back in its place",
    async () =>
      (await app.run("document.querySelector('.proposed').innerText")).replace(/\s+/g, "") === "已记住one撤销已撤销two已记住three撤销",
  );
  assert.match(kept().project, /: one\n.*: three\n$/);
  await say("自己记 two");
  await app.until(
    "only the new one to be told",
    async () => (await app.run("document.querySelector('.proposed')?.innerText"))?.replace(/\s+/g, "") === "已记住two撤销",
  );
});

test("a pure from before it: no page, no row and no error", async () => {
  const older = await openApp({ agent, settings: { projects: [project], lang: "zh" } });
  try {
    await older.see(".pick", "fake-1");
    await older.key(",", 2);
    await older.see("nav .row", "技能");
    await older.gone("nav .row", "记忆");
    await older.key("Escape");
    await older.type("which 记住");
    await older.key("Enter");
    await older.see(".end");
    assert.equal(await older.run("document.querySelectorAll('.suggested, .trouble').length"), 0);
  } finally {
    await older.close();
  }
});
