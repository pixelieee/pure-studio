// Ctrl+F: what it finds beside the words of a conversation, and in a file.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

const seek = async (words) => {
  await app.run("document.querySelector('#within').select()");
  await app.call("Input.insertText", { text: words });
};
/** Type and press Enter before the window has looked for the words. */
const seekAtOnce = (words) =>
  app.run(`(() => {
    const field = document.querySelector("#within");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, ${JSON.stringify(words)});
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  })()`);
const tally = "document.querySelector('.within .tally').textContent";
/** The marked place, when it is in sight: its words, and what it stands in. */
const here = `(() => {
  const [here] = CSS.highlights.get("here") ?? [];
  const at = here?.getBoundingClientRect();
  const box = document.querySelector(".within")?.parentElement.querySelector(".scroll").getBoundingClientRect();
  return here && at.height && at.top > box.top && at.bottom < box.bottom && at.left >= box.left && at.right <= box.right ? here.toString() : "";
})()`;
const opened = "document.querySelectorAll('.talk .step[aria-expanded=true], .talk .over[aria-expanded=true]').length";

test("words in the lines of steps are found, and folded ones open when one gets there", async () => {
  await start("go on");
  await app.click(".ask .once");
  await app.see(".end");
  await app.key("f", 2);
  // The line says it, and so do its two parts together.
  await seek("npm test");
  await app.is(tally, "1/1");
  await app.is(here, "npm test");
  await seek("运行 npm test");
  await app.is(here, "运行npm test");
  assert.equal(await app.run(opened), 0);
  // A thought that is closed.
  await seek("先看它怎么读");
  await app.is(tally, "1/1");
  await app.is(here, "先看它怎么读");
  assert.equal(await app.run(opened), 1);
  // What a tool gave back, in a step in a line; Enter does not go past the first.
  await app.key("Escape");
  await app.gone(".within");
  await app.click(".step[aria-expanded=true]", "思考");
  await app.is(opened, 0);
  await app.key("f", 2);
  await app.is(tally, "1/1");
  // Enter comes before the words were looked for: it is meant for them, not for what was found last time.
  await seekAtOnce("export const a = 1");
  await app.is(here, "export const a = 1");
  // The line and the step.
  await app.is(opened, 2);
  // As many places as before when all is open, or closed again.
  await seek("config");
  await app.is(`Number(${tally}.split("/")[1]) > 2`, true);
  const all = (await app.run(tally)).split("/")[1];
  await app.click(".run > .step");
  await app.is(opened, 0);
  await app.is(`${tally}.split("/")[1]`, all);
  await app.key("Escape");
  await app.gone(".within");
  // What was looked for last is there again, and typing replaces it.
  await app.key("f", 2);
  await app.is(tally, `1/${all}`);
  await app.is(
    "(({ value, selectionStart, selectionEnd }) => value.slice(selectionStart, selectionEnd))(document.querySelector('#within'))",
    "config",
  );
  await app.key("Escape");
  await app.gone(".within");
});

test("the box comes and goes without moving what one reads", async () => {
  await start("long");
  await app.see(".end");
  const last = "document.querySelector('.end').getBoundingClientRect().bottom";
  const was = await app.run(last);
  // Also with the words of the last time, which stand far above here; Enter leads there.
  await app.key("f", 2);
  await seek("第 100 段");
  await app.is(here, "第 100 段");
  await app.key("Escape");
  await app.gone(".within");
  await app.click(".newest");
  await app.gone(".newest");
  await app.is(last, was);
  await app.key("f", 2);
  await app.is(tally, "1/1");
  await app.is(last, was);
  await app.key("Escape");
  await app.gone(".within");
  await app.is(last, was);
  await app.key("f", 2);
  await app.is(tally, "1/1");
  await app.key("Enter");
  await app.is(here, "第 100 段");
  await app.key("Escape");
});

test("who is at a file in the pane finds words in that file, and it stays open where it lies over the conversation", async () => {
  fs.mkdirSync(path.join(project, "src"), { recursive: true });
  const lines = Array.from({ length: 300 }, (_, i) => `export const a${i} = ${i};`);
  lines[250] = `${" ".repeat(400)}reduce`;
  fs.writeFileSync(path.join(project, "src/cart.mjs"), lines.join("\n"));
  await start("which reduce");
  await app.see(".end");
  await app.click("header .aside");
  await app.tab("文件");
  await app.click(".leaf", "src");
  await app.click(".leaf", "cart.mjs");
  await app.click(".source", "export");
  await app.key("f", 2);
  await app.see(".reads .within");
  await seek("reduce");
  await app.is(tally, "1/1");
  await app.is(here, "reduce");
  // Back in the file, the next search is in it too.
  await app.key("Escape");
  await app.gone(".within");
  await app.key("f", 2);
  await app.see(".reads .within");
  await app.key("Escape");
  // At the message box it is the conversation that is meant.
  await app.run("document.querySelector('#message').focus()");
  await app.key("f", 2);
  await app.see(".view > .within");
  await seek("reduce");
  await app.is(tally, "1/1");
  await app.key("Escape");
  await app.call("Emulation.setDeviceMetricsOverride", { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
  await app.see(".narrow .review");
  await app.key("f", 2);
  await app.see(".reads .within");
  await app.see(".source");
  await app.call("Emulation.clearDeviceMetricsOverride");
});

test("a long message shows its beginning, all of it on a click, and what is looked for in it", async () => {
  const lines = Array.from({ length: 60 }, (_, i) => `row ${i} which`).join("\n");
  await start(lines);
  await app.see(".end");
  const tall = "[...document.querySelectorAll('.mine')].at(-1).getBoundingClientRect().height";
  assert.ok((await app.run(tall)) < 320);
  await app.click(".mine button", "展开");
  await app.see(".mine button", "收起");
  assert.ok((await app.run(tall)) > 1400);
  await app.click(".mine button", "收起");
  await app.key("f", 2);
  await seek("row 57");
  await app.is(tally, "1/1");
  await app.is(here, "row 57");
  await app.key("Escape");
  await app.see(".mine button", "展开");
});
