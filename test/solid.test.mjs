// Solid buttons stay so under the pointer: what is written on them can be read.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

/** The ground of the arrow beside "allow once" and its colour, and the ground of the button it belongs to. */
const colours = () =>
  app.run(`(() => {
    const of = (selector, what) => getComputedStyle(document.querySelector(selector))[what];
    return [of(".split .other-yes", "backgroundColor"), of(".split .other-yes .icon", "color"), of(".split .once", "backgroundColor")];
  })()`);

for (const theme of ["dark", "light"])
  test(`the arrow beside "allow once" can be seen under the pointer and while its menu is open, ${theme}`, async () => {
    await app.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
    await start("fix it");
    await app.see(".split .other-yes");
    const [ground, sign, once] = await colours();
    assert.equal(ground, once);
    assert.notEqual(sign, ground);
    const [x, y] = await app.run(
      "(r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('.split .other-yes').getBoundingClientRect())",
    );
    await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await app.see(".split .other-yes:hover");
    assert.deepEqual(await colours(), [ground, sign, once]);
    await app.click(".split .other-yes");
    await app.see(".split .menu:popover-open");
    assert.deepEqual(await colours(), [ground, sign, once]);
    await app.key("Escape");
  });
