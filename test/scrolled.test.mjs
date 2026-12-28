// Where a page is after the wheel was turned: told by the frames that it draws, however long they take.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { SCROLLED } from "../src/main/browser/scripts.ts";

/** The place that is told, when the frames that the page draws show these places. How many it took, too. `ends`: it says so with the last. */
async function placeAfter(places, ends = false) {
  const page = { scrollTop: 0, scrollHeight: 3000 };
  let next;
  let said;
  const document = Object.assign(new EventTarget(), { scrollingElement: page });
  const globals = { document, innerHeight: 1000, requestAnimationFrame: (f) => (next = f) };
  vm.runInNewContext(SCROLLED, globals).then((place) => (said = [...place]));
  let frames = 0;
  for (const place of places) {
    await new Promise(setImmediate);
    if (said) break;
    page.scrollTop = place;
    frames++;
    if (ends && frames === places.length) document.dispatchEvent(new Event("scrollend"));
    next();
  }
  await new Promise(setImmediate);
  return { said, frames };
}

test("a page stands still once it says that the scroll has ended, or two frames show the same place", async () => {
  assert.deepEqual(await placeAfter([850], true), { said: [1.9, 3], frames: 1 });
  assert.deepEqual(await placeAfter([200, 500, 850], true), { said: [1.9, 3], frames: 3 });
  assert.deepEqual(await placeAfter([200, 850, 850, 0]), { said: [1.9, 3], frames: 3 }, "it had said so before");
  assert.deepEqual(await placeAfter([0, 0]), { said: [1, 3], frames: 2 }, "it can't go on");
  assert.equal((await placeAfter([850])).said, undefined, "it may still move");
});
