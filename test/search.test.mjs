// Searching what was said: the search box lists the conversations, and the one that is chosen opens at the words.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
let app;
before(async () => {
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "light" }, env: { FAKE_LONG: "1" } });
});
after(async () => {
  await app.close();
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const find = async (text) => {
  await app.key("k", 2);
  await app.see(".find input");
  await app.call("Input.insertText", { text });
  await app.see(".hit.two", "一段很长的对话");
};
/** Whether the words are in view, not only in the page. */
const inView = `(() => {
  const p = [...document.querySelectorAll(".prose p")].find((p) => p.textContent.includes("The JSON parser stops"));
  const box = document.querySelector(".talk").getBoundingClientRect(), at = p?.getBoundingClientRect();
  return !!at && at.top > box.top && at.bottom < box.bottom;
})()`;

test("a conversation is found by what was said in it, and opens there with the words marked", async () => {
  await find("parser json");
  await app.is("[...document.querySelectorAll('.hit.two mark')].map((m) => m.textContent)", ["JSON", "parser"]);
  await app.see(".hit .line", "The JSON parser stops at the first comma.");
  await app.click(".hit.two", "一段很长的对话");
  await app.see(".prose", "The JSON parser stops");
  await app.is(inView, true);
  await app.is("[...CSS.highlights.get('found')].map(String).sort()", ["JSON", "parser"]);
});

test("in a conversation that is open already the search leads there too", async () => {
  await app.click("[aria-label='回到最新']");
  await app.is(inView, false);
  await find("first comma");
  await app.click(".hit.two", "一段很长的对话");
  await app.is(inView, true);
});
