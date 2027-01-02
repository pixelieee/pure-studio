// Shapes of the board that are copied, put in a group and locked, by the menu of a right click and by keys.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { changeFrom, toldOf } from "../src/shared/board.ts";
import { agent, project } from "./shared.mjs";
import { openApp } from "./window.mjs";

// The clipboard of the computer stays as it is: what is written to it is held here, and the system's paste brings that.
let app;
before(async () => {
  app = await openApp({ agent, inspect: true, settings: { projects: [project], lang: "zh" } });
  await app.run("void (navigator.clipboard.writeText = async (text) => void (window.held = text))");
  await app.main(`(() => {
    const { webContents } = require("electron").BrowserWindow.getAllWindows()[0];
    webContents.paste = () => webContents.executeJavaScript(${JSON.stringify(`(() => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", window.held ?? "");
      document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    })()`)});
  })()`);
});
after(() => app.close());

const box = (id, x, y = 0) => ({ id, kind: "box", x, y, w: 160, h: 72, text: id });
const HTML = `<!doctype html><html><head><style>body{margin:0}p{margin:10px;height:30px}</style></head><body><div><p>First</p><p>Second</p></div></body></html>`;
const mouse = (type, x, y, more = {}) =>
  app.call("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: type === "mouseMoved" ? "none" : "left",
    buttons: type === "mousePressed" ? 1 : 0,
    clickCount: 1,
    ...more,
  });
const middle = (e) => app.run(`(({ x, y, width, height }) => [x + width / 2, y + height / 2])(${e}.getBoundingClientRect())`);
/** The box that has these words. */
const shape = (words) => `[...document.querySelectorAll('.board .a-box')].findLast((e) => e.textContent === "${words}")`;
async function click(at, more = {}) {
  await mouse("mouseMoved", ...at);
  await mouse("mousePressed", ...at, more);
  await mouse("mouseReleased", ...at, more);
}
async function menu(at) {
  await click(at, { button: "right", buttons: 2 });
  await app.see(".menu.context");
}
const entry = (name) => app.click(".menu.context .entry", name);
const chosen = "document.querySelectorAll('.board rect.chosen').length";
const boxes = "[...document.querySelectorAll('.board .a-box')].map((e) => e.textContent).join()";
const places =
  "[...document.querySelectorAll('.board .a-box rect')].map((e) => [e.getAttribute('x'), e.getAttribute('y')].join(':')).join()";
const lines = "document.querySelectorAll('.board .an-arrow:not(.chosen *)').length";
const inPage = (name) => `document.querySelector('.a-page iframe[title="${name}"]')?.contentDocument?.body?.textContent`;
const off = (name) => `[...document.querySelectorAll('.menu.context .entry')].find((e) => e.textContent.startsWith("${name}"))?.disabled`;
/** In the middle of the board, over nothing. */
const ground = () =>
  app.run("(({ x, width, bottom }) => [x + width / 2, bottom - 100])(document.querySelector('.board').getBoundingClientRect())");

test("shapes are copied with the arrow between them, and land beside those they come from", async () => {
  const shapes = [box("One", 0), box("Two", 260), { id: "a", kind: "arrow", from: "One", to: "Two" }];
  await app.type(
    `browse! ${JSON.stringify([["board_edit", { shapes: [...shapes, { id: "home", kind: "page", w: 500, h: 300, text: "Home", html: HTML }] }]])}`,
  );
  await app.key("Enter");
  await app.see(".end");
  await app.is(inPage("Home"), "FirstSecond");
  await click(await middle(shape("One")));
  await click(await middle(shape("Two")), { modifiers: 8 });
  await app.key("c", 2);
  await app.see(".copied", "已复制");
  await app.is("held", "One\nTwo");
  await app.key("v", 2);
  await app.is(boxes, "One,Two,One,Two");
  await app.is(places, "0:0,260:0,20:20,280:20");
  await app.is(lines, 2);
  await app.is(chosen, 2);
  // Another paste is beside that one, and it is one step back.
  await app.key("v", 2);
  await app.is(places, "0:0,260:0,20:20,280:20,40:40,300:40");
  await app.key("z", 2);
  await app.key("z", 2);
  await app.is(boxes, "One,Two");
});

test("from the menu on the ground it is pasted there, and words from elsewhere come as words", async () => {
  await app.run("void (window.held = 'Said elsewhere')");
  const at = await ground();
  await menu(at);
  assert.equal(await app.run("document.querySelectorAll('.menu.context .entry').length"), 2);
  await entry("粘贴");
  await app.see(".board .a-text, .board svg text", "Said elsewhere");
  const is = await middle("[...document.querySelectorAll('.board svg text')].find((e) => e.textContent === 'Said elsewhere')");
  assert.ok(Math.hypot(is[0] - at[0], is[1] - at[1]) < 12, `${is} is at ${at}`);
  await app.key("z", 2);
});

test("a page is duplicated beside itself, with a name of its own", async () => {
  await menu(await middle("document.querySelector('.page-name[data-of=home] .cut')"));
  await entry("创建副本");
  await app.is(inPage("Home (2)"), "FirstSecond");
  const [a, b] = await app.run(
    "[...document.querySelectorAll('.a-page foreignObject')].map((e) => [e.getAttribute('x'), e.getAttribute('y')].map(Number))",
  );
  assert.deepEqual(b, [a[0] + 620, a[1]]);
  await app.key("Delete");
  await app.is("document.querySelectorAll('.a-page').length", 1);
});

test("a click takes the whole group, and another one the shape in it", async () => {
  await click(await middle(shape("One")));
  await menu(await middle(shape("One")));
  await app.is(off("编组"), true);
  await app.key("Escape");
  await click(await middle(shape("Two")), { modifiers: 8 });
  await app.key("g", 2);
  await click(await ground());
  await app.is(chosen, 0);
  await click(await middle(shape("One")));
  await app.is(chosen, 2);
  await app.key("ArrowDown", 8);
  await app.is(places, "0:10,260:10");
  await click(await middle(shape("One")));
  await app.is(chosen, 1);
  await app.key("ArrowDown", 8);
  await app.is(places, "0:20,260:10");
  await click(await ground());
  await menu(await middle(shape("One")));
  await entry("取消编组");
  await click(await ground());
  await click(await middle(shape("One")));
  await app.is(chosen, 1);
});

test("what is locked stays where it is, for the keys, a drag and the agent, until it is unlocked", async () => {
  await app.key("l", 10);
  await app.key("ArrowDown", 8);
  await app.key("Delete");
  await app.is(places, "0:20,260:10");
  const at = await middle(shape("One"));
  await mouse("mousePressed", ...at);
  await mouse("mouseMoved", at[0] + 30, at[1] + 30, { button: "left", buttons: 1 });
  await mouse("mouseReleased", at[0] + 30, at[1] + 30);
  await app.is(places, "0:20,260:10");
  await app.is(chosen, 0);
  await app.key("a", 2);
  await app.is(chosen, 2);
  await menu(at);
  await app.is(off("删除"), true);
  await entry("解除锁定");
  await app.key("Delete");
  await app.is(boxes, "Two");
});

test("a part of a page is duplicated, copied and pasted after another one; a locked page is not changed", async () => {
  const part = (words) =>
    app.run(`(() => {
      const f = document.querySelector('.a-page iframe'), on = f.getBoundingClientRect(), k = on.width / f.offsetWidth;
      const e = [...f.contentDocument.querySelectorAll("p")].findLast((o) => o.textContent === "${words}").getBoundingClientRect();
      return [on.x + (e.x + 20) * k, on.y + (e.y + e.height / 2) * k];
    })()`);
  await menu(await part("First"));
  await app.see(".the-part > i");
  await entry("创建副本");
  await app.is(inPage("Home"), "FirstFirstSecond");
  await menu(await part("Second"));
  await entry("剪切");
  await app.is(inPage("Home"), "FirstFirst");
  await click(await part("First"));
  await app.see(".the-part > i");
  await app.key("v", 2);
  await app.is(inPage("Home"), "FirstFirstSecond");
  await menu(await middle("document.querySelector('.page-name[data-of=home] .cut')"));
  await entry("锁定");
  await app.see(".page-name [aria-label='解除锁定 Home']");
  await menu(await part("First"));
  await app.is(off("创建副本"), true);
  await app.is("[...document.querySelectorAll('.part-acts button')].map((e) => e.textContent).join()", "添加评论,选中外层");
  await app.key("Escape");
  await app.key("Escape");
  await app.click(".page-name [aria-label='解除锁定 Home']");
  await click(await part("First"));
  await app.see(".part-acts button", "删除");
});

test("the agent is told of a lock, and that it holds for it too", () => {
  const board = [{ ...box("one", 0), locked: true }];
  assert.match(toldOf(board), /^one: box "one" at 0, 0, 160×72, locked by the user$/);
  assert.throws(() => changeFrom(board, { shapes: [{ id: "one", x: 9 }] }), /The user has locked one/);
  assert.throws(() => changeFrom(board, { remove: ["one"] }), /The user has locked one/);
});
