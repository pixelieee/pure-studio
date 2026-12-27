// The sidebar by the keyboard: from task to task, and inside the list.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const [one, two, store] = ["one-", "two-", "store-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
const ALT = 1;
const CTRL = 2;
let app;

before(async () => {
  for (const [i, title] of ["first", "second", "third"].entries())
    fs.writeFileSync(
      path.join(store, `x${i}.json`),
      JSON.stringify({ id: `x${i}`, title, cwd: one, model: "fake-1", updated: Date.now() - 1000 * (i + 1) }),
    );
  app = await openApp({ agent, settings: { projects: [one, two], pinned: ["x2"], lang: "zh" }, env: { FAKE_STORE: store } });
  await app.see("nav .row", "second");
  await app.see("nav .row", "别处的任务");
});
after(async () => {
  await app?.close();
  for (const dir of [one, two, store]) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const title = (text) => app.see("header .title", text);
const at = () => app.run("document.activeElement.getAttribute('aria-label') ?? document.activeElement.innerText.split('\\n')[0]");
const goes = async (key, to) => {
  await app.key(key);
  assert.equal(await at(), to, key);
};

test("the next and the last task, in the order of the list, also while it is closed", async () => {
  await app.key("ArrowDown", ALT);
  await title("third"); // pinned, so it is the first
  await app.key("ArrowDown", ALT);
  await title("first");
  await app.key("ArrowDown", ALT);
  await title("second");
  await app.key("b", CTRL);
  await app.gone("nav");
  await app.key("ArrowUp", ALT);
  await title("first");
  await app.key("1", CTRL);
  await title("third");
  await app.key("3", CTRL);
  await title("second");
  await app.key("9", CTRL); // there is none
  await title("second");
  await app.key("b", CTRL);
  await app.see("nav");
});

test("the list is one stop for Tab, and the arrow keys walk in it", async () => {
  await app.is("document.querySelectorAll('.projects button[tabindex=\"0\"]').length", 1);
  await app.run("document.querySelector('.projects button[tabindex=\"0\"]').focus()");
  assert.equal(await at(), "second"); // the task in front
  await goes("ArrowUp", "first");
  await goes("ArrowUp", path.basename(one));
  await goes("ArrowUp", "整理侧栏");
  await goes("ArrowRight", "添加项目");
  await goes("ArrowLeft", "整理侧栏");
  await goes("ArrowUp", "third");
  await goes("ArrowUp", "third");
  await goes("ArrowRight", "归档");
  await goes("ArrowRight", "更多");
  await goes("ArrowDown", "整理侧栏");
  await goes("End", "别处的任务");
  await goes("Home", "third");
  await app.is("document.querySelectorAll('.projects button[tabindex=\"0\"]').length", 1);
});

test("← folds a project and → opens it", async () => {
  await goes("ArrowDown", "整理侧栏");
  await goes("ArrowDown", path.basename(one));
  await goes("ArrowLeft", path.basename(one));
  await app.gone("nav .row", "first");
  await goes("ArrowDown", path.basename(two));
  await goes("ArrowUp", path.basename(one));
  await goes("ArrowRight", path.basename(one));
  await app.see("nav .row", "first");
  await goes("ArrowRight", "更多");
  // Folded away it is no next task either.
  await goes("ArrowLeft", path.basename(one));
  await app.key("ArrowLeft");
  await app.gone("nav .row", "first");
  await app.key("1", CTRL);
  await title("third");
});

test("back to the message box", async () => {
  await app.run("document.activeElement.blur()");
  await app.key("l", CTRL);
  await app.is("document.activeElement.id", "message");
});
