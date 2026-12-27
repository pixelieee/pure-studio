// A long message of the user is unfolded: what was at the top of the view stays there.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const words = `which\n${Array.from({ length: 59 }, (_, i) => `line ${i + 2}`).join("\n")}`;
const top = () => app.run("Math.round(document.querySelector('.all-of-it').getBoundingClientRect().top)");
/** What moves in has arrived, and what goes by a new height has done so. */
const settled = () =>
  app.run(`Promise.allSettled(document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations < 9).map((a) => a.finished))
    .then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0)))))`);

test("a long message begins where it began when it is unfolded, and goes on doing so", async () => {
  await start(words);
  await app.see(".end");
  await settled();
  const before = await top();
  await app.click(".more-of-it", "展开");
  await app.see(".more-of-it", "收起");
  await settled();
  assert.equal(await top(), before);
  // The message box takes room from the conversation.
  await app.type("1\n2\n3\n4\n5\n6");
  await settled();
  assert.equal(await top(), before);
  await app.see(".newest");
});

test("so it is by the keyboard, and who comes back to the end stays at the end", async () => {
  await app.run("document.querySelector('.more-of-it').focus({ preventScroll: true })");
  await app.key("Enter");
  await app.see(".more-of-it", "展开");
  await settled();
  const before = await top();
  await app.key("Enter");
  await app.see(".more-of-it", "收起");
  await settled();
  assert.equal(await top(), before);
  await app.click(".newest");
  const left = "(b => Math.round(b.scrollHeight - b.scrollTop - b.clientHeight))(document.querySelector('.talk'))";
  await app.is(left, 0);
  await app.type("\n7\n8");
  await settled();
  assert.equal(await app.run(left), 0);
});
