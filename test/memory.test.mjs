// What the window still knows when it is opened again: its place, its project, its sidebar, and what was not sent yet.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { placeOn, readPlace, writePlace } from "../src/main/system/window-place.ts";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const main = { x: 0, y: 0, width: 1920, height: 1040 };
const second = { x: 1920, y: -200, width: 2560, height: 1400 };
const old = (box) => ({ x: 100, y: 80, width: 1000, height: 700, full: false, ...box });

test("the window opens where it was, while that screen is there", () => {
  const { full: _, ...box } = old();
  assert.deepEqual(placeOn([main], old()), box);
  assert.deepEqual(placeOn([main, second], old({ x: 3000, y: 40 })), { ...box, x: 3000, y: 40 });
  // Partly outside, as the user had left it.
  assert.deepEqual(placeOn([main], old({ x: -500 })), { ...box, x: -500 });
  assert.deepEqual(placeOn([main], null), { x: 320, y: 110, width: 1280, height: 820 });
});

test("a window whose screen is gone comes to the middle of the main one, and none is larger than its screen", () => {
  assert.deepEqual(placeOn([main], old({ x: 3000, y: 40 })), { x: 460, y: 170, width: 1000, height: 700 });
  // Its title bar is out of reach: above the screen, below it, or all but a strip.
  for (const box of [{ y: -300 }, { y: 1035 }, { x: 1850 }, { x: -950 }])
    assert.deepEqual(placeOn([main], old(box)), { x: 460, y: 170, width: 1000, height: 700 });
  assert.deepEqual(placeOn([main], old({ x: 0, y: 0, width: 5000, height: 3000 })), main);
  assert.deepEqual(placeOn([{ ...main, width: 640, height: 400 }], null), { x: 0, y: 0, width: 640, height: 480 });
});

test("a damaged file about the place counts as none", (t) => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "place-")), "window.json");
  t.after(() => clean(path.dirname(file)));
  assert.equal(readPlace(file), null);
  writePlace(file, old({ full: true }));
  assert.deepEqual(readPlace(file), old({ full: true }));
  for (const text of ["{", "null", "[]", '{"x":1,"y":2,"width":"3","height":4}', '{"x":1.5,"y":2,"width":3,"height":4}']) {
    fs.writeFileSync(file, text);
    assert.equal(readPlace(file), null, text);
  }
});

test("the next window has the size, the project, the sidebar and the drafts of the last one", async (t) => {
  const agent = path.join(import.meta.dirname, "fake-pure.mjs");
  const [one, two, store] = ["one-", "two-", "store-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
  let app;
  t.after(async () => {
    await app?.close();
    clean(one, two, store);
  });
  const env = { FAKE_STORE: store };
  const draft = (text) => app.is("document.querySelector('textarea').value", text);
  app = await openApp({ agent, settings: { projects: [one, two], lang: "zh" }, env });
  await app.see(".pick", path.basename(one));
  await app.is("document.querySelectorAll('nav').length", 1);
  // The tasks of both are there: from here on nothing moves away from under the pointer.
  await app.is("[...document.querySelectorAll('nav .projects section')].map(s => !!s.querySelector('.line'))", [true, true]);
  await app.click(`.project[data-glide=${JSON.stringify(two)}] [aria-label='新任务']`);
  await app.see(".pick", path.basename(two));
  await app.type("which of them");
  await app.key("Enter");
  await app.see(".end");
  await app.type("which is not sent");
  await app.key("n", 2);
  await app.type("which idea");
  await app.key("b", 2);
  await app.gone("nav");
  // As if it had been smaller, on a screen that is not there any more, and then filled that one.
  const { data } = app;
  const kept = await app.until("the place in its file", () => readPlace(path.join(data, "window.json")));
  assert.deepEqual([kept.width, kept.height, kept.full], [1280, 820, false]);
  await app.close(true);
  writePlace(path.join(data, "window.json"), old({ x: 99_000, full: true }));

  app = await openApp({ agent, data, env });
  await app.see(".pick", path.basename(two));
  await app.is("[innerWidth, innerHeight].join()", "1000,700");
  // Somebody may work or sleep beside this: a window under test stays off the screen, also one that is to fill it.
  assert.ok((await app.run("screenX + outerWidth")) < 0);
  await app.is("document.querySelectorAll('nav').length", 0);
  await draft("which idea");
  // Typing goes on where the words end.
  await app.is("[document.activeElement.id, document.activeElement.selectionStart].join()", "message,10");
  await app.key("Enter");
  await app.see(".end");
  await app.key("b", 2);
  await app.click("nav .row", "which of them");
  await app.see(".mine", "which of them");
  await draft("which is not sent");
  await app.key("Enter");
  await app.see(".mine", "which is not sent");
  await app.close(true);

  // What was sent is no draft any more.
  app = await openApp({ agent, data, env });
  await app.see(".pick", path.basename(two));
  await draft("");
  await app.click("nav .row", "which of them");
  await app.see(".mine", "which of them");
  await draft("");
});
