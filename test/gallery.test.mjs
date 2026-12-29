// A picture over all of the window, and the way from it to the others.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const shown = "document.querySelector('dialog.whole[open] .beheld img')";
const wide = () => app.run(`${shown}.getBoundingClientRect().width`);

test("the pictures of a conversation are one key apart, and the wheel makes one larger where the pointer is", async () => {
  await app.key("n", 2);
  await app.see(".pick", "fake-1");
  await app.run(`(async () => {
    const files = new DataTransfer();
    for (const [n, w] of [[1, 1600], [2, 800], [3, 400]]) {
      const canvas = new OffscreenCanvas(w, 400);
      canvas.getContext("2d").fillRect(0, 0, w, 300);
      files.items.add(new File([await canvas.convertToBlob()], n + ".png", { type: "image/png" }));
    }
    document.querySelector("textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: files, bubbles: true, cancelable: true }));
  })()`);
  await app.is("document.querySelectorAll('.say .thumb').length", 3);
  await app.run("document.querySelectorAll('.say .thumb')[1].click()");
  await app.see(".beheld-count", "2 / 3");
  await app.is(`${shown}.naturalWidth`, 800);
  await app.key("ArrowRight");
  await app.is(`${shown}.naturalWidth`, 400);
  // The last one is the end.
  await app.key("ArrowRight");
  await app.see(".beheld-count", "3 / 3");
  await app.gone(".beheld-turn.is-right button");
  await app.click(".beheld-turn.is-left button");
  await app.key("ArrowLeft");
  await app.is(`${shown}.naturalWidth`, 1600);
  await app.until("all of it", async () => (await wide()) > 0);
  const all = await wide();
  const room = await app.run("document.querySelector('.beheld').clientWidth");
  assert.ok(all <= room);
  const [x, y] = await app.run(`(({ x, y, width, height }) => [x + width / 4, y + height / 2])(${shown}.getBoundingClientRect())`);
  await app.call("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -400 });
  await app.until("a larger one", async () => (await wide()) > all * 2);
  // What was under the pointer is there still: a quarter of the way along.
  const part = await app.run(`(({ x, width }) => (${x} - x) / width)(${shown}.getBoundingClientRect())`);
  assert.ok(Math.abs(part - 0.25) < 0.02, `${part}`);
  await app.key("0");
  await app.until("all of it again", async () => Math.abs((await wide()) - all) < 1);
  // A click beside it closes it; the message has kept its pictures.
  const ground = await app.run("(({ x, y }) => [x + 4, y + 4])(document.querySelector('.beheld').getBoundingClientRect())");
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x: ground[0], y: ground[1], button: "left", clickCount: 1 });
  await app.gone("dialog.whole[open]");
  await app.is("document.querySelectorAll('.say .thumb').length", 3);
});

test("a step that has a picture shows it small at the end of its line, until it is opened", async () => {
  await app.type("shot");
  await app.key("Enter");
  await app.see(".step .tinies img");
  await app.click(".item:last-child .step .over, .item:last-child button.step");
  await app.see(".opened .thumb");
  await app.gone(".tinies");
});

const count = "document.querySelector('dialog.whole[open] .beheld-count')?.innerText";
/** Whether a click there gets to it, and not to what lies over it. */
const free = (selector) =>
  app.run(`(() => {
    const e = document.querySelector(${JSON.stringify(selector)});
    const { x, y, width, height } = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })()`);

test("a small picture opens on a click, on the line of a series and on that of a step, with all others beside it", async () => {
  await start("five looks");
  await app.see(".end");
  const line = ".item:last-child .run";
  await app.is(`document.querySelector("${line} .tinies").innerText.trim()`, "+2");
  assert.equal(await free(`${line} .glance:nth-of-type(2)`), true);
  await app.click(`${line} .glance:nth-of-type(2)`);
  await app.is(count, "2 / 5");
  // The system draws the buttons of the window at the top right: nothing of ours is there.
  const tools = await app.run("(({ x, y, right }) => ({ x, y, right }))(document.querySelector('.beheld-tools').getBoundingClientRect())");
  const wide = await app.run("innerWidth");
  assert.ok(tools.y > 44 || tools.right < wide - 146, JSON.stringify(tools));
  await app.key("Escape");
  await app.gone("dialog.whole[open]");
  // The line itself did not open with it. What is only counted leads to the first that is not seen.
  await app.is(`document.querySelector("${line} > .step").ariaExpanded`, "false");
  await app.click(`${line} .glance:nth-of-type(4)`);
  await app.is(count, "4 / 5");
  await app.key("Escape");
  await app.click(`${line} > .step`);
  await app.is(`document.querySelectorAll("${line} .opened .glance").length`, 5);
  assert.equal(await free(`${line} .opened .glance`), true);
  await app.click(`${line} .opened .glance`);
  await app.is(count, "1 / 5");
  await app.key("Escape");
});

test("the window stays in sight behind a picture, and a click beside the picture leads back to it", async () => {
  await start("five looks");
  await app.see(".end");
  for (const [x, y] of [
    [20, 20],
    [300, 300],
  ]) {
    await app.click(".run .glance");
    await app.see(".whole[open] .beheld-count", "1 / 5");
    await app.is("getComputedStyle(document.querySelector('.whole[open]')).backgroundColor", "rgba(0, 0, 0, 0)");
    await app.is(
      "/^rgba\\(.*, 0\\.\\d+\\)$/.test(getComputedStyle(document.querySelector('.whole[open]'), '::backdrop').backgroundColor)",
      true,
    );
    for (const type of ["mousePressed", "mouseReleased"])
      await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    await app.gone(".whole[open]");
  }
});
