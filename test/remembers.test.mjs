// What pure remembers: the page of the settings, and what the agent would remember, which only a click writes down.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fullness, linesOf, saidIn } from "../src/ui/memory/lines.ts";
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
  await app.press("nav .row", "记忆");
};
/** What stands in a group of the page, by its title. */
const rows = (title = "这个项目") =>
  `[...document.querySelectorAll(".page section")].find((s) => s.querySelector("h2").textContent.startsWith("${title}")).innerText.split("\\n").filter(Boolean).slice(1)`;
/** Take a line of the project out, with the x at its end. */
const remove = async (text) => {
  await app.see(".page section:last-of-type .remembered", text);
  const lines = "[...document.querySelectorAll('.page section:last-of-type .remembered')]";
  const nth = await app.run(`${lines}.findIndex((r) => r.textContent.includes(${JSON.stringify(text)})) + 1`);
  await app.press(`.page section:last-of-type .remembered:nth-child(${nth}) button`);
};

test("the page: what waits comes first, for whom is the user's choice, and the count goes down", async () => {
  await page();
  await app.is("document.querySelector('nav [aria-current=true] .wait').textContent", "2");
  await app.is("[...document.querySelectorAll('.page h2')].map((h) => h.firstChild.textContent)", ["建议", "对所有项目", "这个项目"]);
  await app.see(".suggested", "这次对话读过外部内容 · docs.example.com · wiki");
  await app.press(".suggested .pick", "这个项目");
  await app.press(".suggested .entry", "所有项目");
  await app.press(".suggested .yes", "记住");
  await app.gone(".suggested", "run the tests first");
  await app.is(rows("对所有项目"), ["run the tests first"]);
  assert.match(kept().global, /^- \d{4}-\d\d-\d\d: run the tests first\n$/);
  await app.press(".suggested button", "不用");
  await app.gone(".suggested");
  await app.gone(".page h2", "建议");
  await app.gone("nav [aria-current=true] .wait");
  assert.deepEqual([kept().suggestions, kept().project], [[], PROJECT]);
});

test("a line is added, and one that is there already is refused in words", async () => {
  await app.is(rows(), ["# Notes", "port 4000", "by hand", "use tabs"]);
  await app.press(".page section:last-of-type .add-name input");
  const write = (text) => app.call("Input.insertText", { text });
  await write("no semicolons");
  await app.key("Enter");
  await app.is(rows(), ["# Notes", "port 4000", "by hand", "use tabs", "no semicolons"]);
  await write("no semicolons");
  await app.key("Enter");
  await app.see(".add-name .bad", "已经记过了");
  await app.key("Escape");
  await app.is("[...document.querySelectorAll('.add-name input')].map((i) => i.value)", ["", ""]);
  await app.see("h1", "记忆");
});

test("a line that is taken out can be put back as it was, where it was", async () => {
  await remove("no semicolons");
  await app.gone(".remembered", "no semicolons");
  await remove("by hand");
  await app.is(rows(), ["# Notes", "port 4000", "use tabs"]);
  await app.see("nav .gone", "已移除 · by hand");
  await app.press("nav .gone button", "撤销");
  await app.is(rows(), ["# Notes", "port 4000", "by hand", "use tabs"]);
  assert.equal(kept().project, PROJECT);
  // A pure that can't do that writes it down again.
  fs.writeFileSync(file, JSON.stringify({ ...kept(), plain: true }));
  await remove("port 4000");
  await app.is(rows(), ["# Notes", "by hand", "use tabs"]);
  await app.press("nav .gone button", "撤销");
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

test("a pure from before it: no page and no error", async () => {
  const older = await openApp({ agent, settings: { projects: [project], lang: "zh" } });
  try {
    await older.see(".pick", "fake-1");
    await older.key(",", 2);
    await older.see("nav .row", "技能");
    await older.gone("nav .row", "记忆");
    assert.equal(await older.run("document.querySelectorAll('.trouble').length"), 0);
  } finally {
    await older.close();
  }
});
