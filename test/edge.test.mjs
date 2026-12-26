// The edge between the sidebar and the page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared } from "./shared.mjs";

openShared();

const mouse = (type, x, clickCount = 1) =>
  app.call("Input.dispatchMouseEvent", { type, x, y: 400, button: "left", buttons: 1, clickCount });
const edge = () => app.run("document.querySelector('.edge').getBoundingClientRect().x");
const wide = (width) => app.is("[...document.querySelectorAll('nav, .corner')].map(e => e.getBoundingClientRect().width)", [width, width]);

test("the edge follows the pointer up to its limits, and the width is kept", async () => {
  const x = await edge();
  await mouse("mousePressed", x + 2);
  await mouse("mouseMoved", x + 42);
  await wide(304);
  assert.equal(app.settings().sideWidth, undefined, "written once, when it is let go");
  await mouse("mouseMoved", x + 900);
  await wide(400);
  // Far below the least it stays open.
  await mouse("mouseMoved", 3);
  await wide(220);
  await mouse("mouseMoved", x + 62);
  await mouse("mouseReleased", x + 62);
  await wide(324);
  await app.until("the width in the file", () => app.settings().sideWidth === 324);
  // The settings are as wide, and a sidebar that comes back is too.
  await app.key(",", 2);
  await app.see("nav h6");
  await wide(324);
  await app.key(",", 2);
  await app.key("b", 2);
  await app.gone("nav");
  assert.equal(await app.run("!!document.querySelector('.edge')"), false);
  await app.key("b", 2);
  await wide(324);
});

test("a drag leaves the keyboard in the message box and gives the water no new canvas", async () => {
  await app.run("document.getElementById('message').focus()");
  const canvas = "document.querySelector('.sea').width";
  const before = await app.run(canvas);
  const x = await edge();
  await mouse("mousePressed", x);
  await mouse("mouseMoved", x - 20);
  await wide(304);
  await mouse("mouseReleased", x - 20);
  assert.equal(await app.run("document.activeElement.id"), "message");
  assert.equal(await app.run(canvas), before);
});

test("the arrow keys move the edge too, and a double click leads back", async () => {
  await app.run("document.querySelector('.edge').focus()");
  await app.key("ArrowLeft");
  await wide(294);
  await app.until("the width in the file", () => app.settings().sideWidth === 294);
  await app.key("End");
  await wide(400);
  const x = await edge();
  for (const n of [1, 2]) {
    await mouse("mousePressed", x, n);
    await mouse("mouseReleased", x, n);
  }
  await wide(264);
  await app.until("the width in the file", () => app.settings().sideWidth === 264);
});

test("a small window has room for less, and the width is there again when it grows", async () => {
  await app.run("document.querySelector('.edge').focus()");
  await app.key("End");
  await wide(400);
  const size = (width) => app.call("Emulation.setDeviceMetricsOverride", { width, height: 700, deviceScaleFactor: 1, mobile: false });
  await size(720);
  await wide(300);
  await app.key("Tab"); // it moves nothing, so it saves nothing
  await size(1200);
  await wide(400);
  assert.equal(app.settings().sideWidth, 400);
});
