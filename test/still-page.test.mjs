// A page of the board that is only a look says so, and one click has the agent make it work.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const LOOK = "<style>body{margin:0;background:#fff}</style><button>Add</button>";
const page = (id, text, html) => ({ id, kind: "page", w: 500, h: 400, text, html });
const last = "[...document.querySelectorAll('.mine')].at(-1).innerText";

test("a page that is only a look can't be run: it is named so, and the agent can add what is missing", async () => {
  await start(
    `browse! ${JSON.stringify([
      [
        "board_edit",
        { shapes: [page("home", "Home", LOOK), page("menu", "Menu", LOOK), page("live", "Live", '<button onclick="1">Go</button>')] },
      ],
    ])}`,
  );
  await app.see(".end");
  await app.see(".page-name [aria-label='运行页面 Live']");
  await app.is("document.querySelectorAll('.page-name [aria-label^=运行页面]').length", 1);
  // The board is over the whole width then, with the conversation out of sight.
  await app.click(".widen");
  await app.click(".page-name [aria-label='单独查看 Live']");
  await app.see(".one-page .leads-back", "Live");
  await app.is("!!document.querySelector('.page-head small')", false);
  await app.click(".leads-back");
  await app.click(".page-name [aria-label='单独查看 Home']");
  await app.see(".page-head small", "静态页面");
  await app.click(".page-head .pick", "添加交互");
  await app.click(".menu:popover-open .entry", "当前页面");
  await app.gone(".page-head");
  await app.see(".mine", "为白板上的「Home」添加交互");
  await app.is(`document.querySelector(".talk").checkVisibility() && ${last}.includes("Menu")`, false);
  await app.gone(".now");
  await app.click(".page-name [aria-label='单独查看 Menu']");
  await app.click(".page-head .pick", "添加交互");
  await app.click(".menu:popover-open .entry", "全部静态页面");
  await app.is(`${last}.includes("「Home」「Menu」添加交互")`, true);
});

test("a page without interaction is looked at on the board itself: its parts are picked there, and it stays where it is", async () => {
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: [page("home", "Home", LOOK), page("menu", "Menu", LOOK)] }]])}`);
  await app.see(".end");
  const scale = "document.querySelector('.board-tools .scale').textContent";
  const narrow = await app.run(scale);
  await app.click(".widen");
  await app.is(`${scale} !== "${narrow}"`, true);
  const before = await app.run(scale);
  await app.click(".page-name [aria-label='单独查看 Home']");
  await app.see(".page-head .leads-back", "Home");
  await app.is("document.querySelectorAll('.board iframe').length", 1);
  const button = `(() => {
    const frame = document.querySelector(".board iframe");
    const r = frame.getBoundingClientRect();
    const b = frame.contentDocument.querySelector("button").getBoundingClientRect();
    const by = r.width / 500;
    return [r.x + (b.x + b.width / 2) * by, r.y + (b.y + b.height / 2) * by, r.x, r.y].map(Math.round);
  })()`;
  const [x, y, left, top] = await app.run(button);
  const mouse = (type, dx = 0) =>
    app.call("Input.dispatchMouseEvent", { type, x: x + dx, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await mouse("mousePressed");
  await mouse("mouseReleased");
  await app.see(".part-acts", "添加评论");
  await mouse("mousePressed");
  await mouse("mouseMoved", 60);
  await mouse("mouseReleased", 60);
  assert.deepEqual((await app.run(button)).slice(2), [left, top]);
  await mouse("mousePressed");
  await mouse("mouseReleased");
  await app.see(".part-acts");
  // The first takes the choice away, the second leads back to what was seen before.
  await app.key("Escape");
  await app.gone(".part-acts");
  await app.key("Escape");
  await app.gone(".page-head");
  await app.is(scale, before);
});
