// The line above what came in a conversation while another one was open.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

const come = path.join(project, "come.txt");
const LINE = ".talk .news-line";
/** Leave a task that waits, let the rest of it come, and go back to it. */
async function away(words, seen = "我先看一下。") {
  fs.rmSync(come, { force: true });
  await start(words);
  if (seen) await app.see(".came", seen);
  else await app.see(".mine", words);
  await app.gone(LINE);
  await app.key("n", 2);
  await app.gone(".talk");
  fs.writeFileSync(come, "");
  // Its own row, not that of a task before it.
  await app.is(
    `[...document.querySelectorAll(".line")].some((l) => l.textContent.includes("${words}") && l.textContent.includes("完成"))`,
    true,
  );
  await app.click(".line button", words);
  await app.see(".end");
}

test("what came meanwhile has a line above it, until one says something", async () => {
  await away("meanwhile half");
  await app.see(LINE, "新内容");
  assert.equal(await app.run(`document.querySelectorAll("${LINE}").length`), 1);
  assert.equal(await app.run(`document.querySelector(".came").textContent.split("新内容")[0]`), "我先看一下。读取a.ts");
  assert.match(await app.run(`document.querySelector(".came").textContent.split("新内容")[1]`), /后来的第 0 段/);
  if (process.env.SHOT) await app.shot(process.env.SHOT);
  await app.type("go on");
  await app.key("Enter");
  await app.gone(LINE);
});

test("much that is new is read from its beginning", async () => {
  await away("meanwhile half and much");
  await app.see(LINE);
  const box = "document.querySelector('.talk').getBoundingClientRect()";
  await app.is(
    `(() => { const y = document.querySelector("${LINE}").getBoundingClientRect().top - ${box}.top; return y >= 0 && y < 60; })()`,
    true,
  );
  // Nothing came since: no line the next time.
  await app.key("n", 2);
  await app.gone(".talk");
  await app.click(".line button", "meanwhile half and much");
  await app.see(".talk");
  await app.gone(LINE);
});

test("an answer that is new as a whole needs no line, and is read from its beginning too", async () => {
  await away("meanwhile much, at first silent", "");
  await app.is(
    `(() => { const y = document.querySelector(".talk .item:last-of-type").getBoundingClientRect().top - document.querySelector(".talk").getBoundingClientRect().top; return y >= 0 && y < 60; })()`,
    true,
  );
  await app.gone(LINE);
});
