// A page of the board that is only a look says so, and one click has the agent make it work.
import assert from "node:assert/strict";
import { test } from "node:test";
import { inRows } from "../src/ui/board/view.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

const LOOK = "<style>body{margin:0;background:#fff}</style><button>Add</button>";
const page = (id, text, html) => ({ id, kind: "page", w: 500, h: 400, text, html });
const ground = "document.querySelector('.board > svg > g').getAttribute('transform')";
const rested = () =>
  app.until("the board to rest", async () => {
    const was = await app.run(ground);
    await app.run("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
    return was === (await app.run(ground));
  });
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
  await app.see(".page-head .leads-back", "Live");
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
  await app.is(`${last}.includes("「Home」「Menu」做成一个可以完整使用的应用")`, true);
});

test("a page without interaction is looked at on the board itself: its parts are picked there, and it stays where it is", async () => {
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: [page("home", "Home", LOOK), page("menu", "Menu", LOOK)] }]])}`);
  await app.see(".end");
  const scale = "document.querySelector('.board-tools .scale').textContent";
  const narrow = await app.run(scale);
  await app.click(".widen");
  await app.is(`${scale} !== "${narrow}"`, true);
  await rested();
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

test("pages follow each other as they are read on the board, and then the board is as it was", async () => {
  const at = (id, x, y, html = LOOK) => ({ ...page(id, id, html), x, y });
  const some = [at("Third", 0, 700), at("Second", 600, 20, '<button onclick="1">Go</button>'), at("First", 0, 0)];
  assert.deepEqual(
    inRows(some).map((s) => s.id),
    ["First", "Second", "Third"],
  );
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: inRows(some) }]])}`);
  await app.see(".end");
  await app.click(".widen");
  await rested();
  const before = await app.run(ground);
  await app.click(".page-name [aria-label='单独查看 First']");
  await app.see(".page-turn .pick", "1 / 3");
  await app.is("document.querySelector('.page-turn [aria-label^=上一页]').disabled", true);
  // The second one runs, the third is only a look again. They stand in the same place, and are as tall as they were made.
  const place =
    "(({ x, y, width, height }) => [x, y, width, height].map(Math.round).join())(document.querySelector('.board .a-page iframe').getBoundingClientRect())";
  const first = await app.run(place);
  await app.click(".page-turn [aria-label^=下一页]");
  await app.see(".page-head .leads-back", "Second");
  await app.see(".a-page iframe.works");
  await app.is(
    "document.querySelector('.a-page iframe.works').getBoundingClientRect().height / document.querySelector('.a-page iframe.works').getBoundingClientRect().width",
    0.8,
  );
  assert.equal(await app.run(place), first);
  await app.key("ArrowRight");
  await app.see(".board > .page-head .leads-back", "Third");
  await app.is("document.querySelector('.page-turn [aria-label^=下一页]').disabled", true);
  await app.click(".page-turn .pick");
  await app.click(".page-turn .menu:popover-open .entry", "First");
  await app.see(".page-turn .pick", "1 / 3");
  await app.click(".page-turn .pick");
  await app.click(".page-turn .menu:popover-open .entry", "Third");
  await app.see(".page-turn .pick", "3 / 3");
  await app.key("Escape");
  await app.gone(".page-head");
  await app.is(ground, before);
});

test("a page that is clicked on in the conversation is gone to, and a frame around it says which it is", async () => {
  const some = Array.from({ length: 4 }, (_, i) => ({ ...page(`p${i}`, `Page ${i}`, LOOK), x: 600 * i, y: 0 }));
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: some }]])}`);
  await app.see(".end");
  await app.run(`window.marked = []; new MutationObserver((all) => {
    for (const { addedNodes } of all) for (const n of addedNodes) if (n.classList?.contains("asked-for")) marked.push(n.getAttribute("class"));
  }).observe(document.body, { childList: true, subtree: true })`);
  const room = (i) => `(() => {
    const [p, b] = [document.querySelector(".a-page iframe[title='Page ${i}']"), document.querySelector(".board")].map((e) => e.getBoundingClientRect());
    return Math.abs(p.x + p.width / 2 - b.x - b.width / 2) < 2 && p.x >= b.x && p.right <= b.right;
  })()`;
  await app.click(".small-page[title='Page 2']");
  await app.is(room(2), true);
  await app.is("marked.length", 1);
  await app.gone(".asked-for");
  await app.click(".small-page[title='Page 0']");
  await app.is(room(0), true);
  await app.is("marked.length", 2);
  // The line of the step that drew them leads there too, and says so again although they are in sight.
  await app.click(".came .step .over");
  await app.is("marked.length", 6);
  // All of them, by the name of the board.
  await app.click(".to-board");
  await app.is("marked.length", 10);
  // While one is looked at by itself, it is that which changes.
  await app.click(".small-page[title='Page 0']");
  await app.click(".page-name [aria-label='单独查看 Page 0']");
  await app.see(".page-turn .pick", "1 / 4");
  await app.click(".small-page[title='Page 1']");
  await app.see(".page-turn .pick", "2 / 4");
});

test("when the pane gets wider or narrower the board stays in the middle, also what is partly out of sight", async () => {
  const some = Array.from({ length: 4 }, (_, i) => page(`p${i}`, `Page ${i}`, LOOK));
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: some }]])}`);
  await app.see(".end");
  const width = "document.querySelector('.board').clientWidth";
  // What is in the middle of the board's window, as a place on the board.
  const middle = () =>
    app.run(`(() => {
      const b = document.querySelector(".board");
      const [, s, x, y] = /scale\\((.+?)\\) translate\\((.+?) (.+?)\\)/.exec(b.querySelector("svg > g").getAttribute("transform")).map(Number);
      return [b.clientWidth / 2 / s - x, b.clientHeight / 2 / s - y].map(Math.round).join();
    })()`);
  const switched = async (by) => {
    const was = await app.run(width);
    await app.click(by);
    let last = 0;
    await app.until("the pane to rest", async () => {
      const is = await app.run(width);
      const rests = is !== was && is === last;
      last = is;
      return rests;
    });
  };
  // Larger, so that not all of it is in sight, over the whole width either.
  for (let i = 0; i < 5; i++)
    await app.run(`(({ x, y, width, height }) => document.querySelector(".board > svg").dispatchEvent(new WheelEvent("wheel", {
    deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true, clientX: x + width / 3, clientY: y + height / 2,
  })))(document.querySelector(".board").getBoundingClientRect())`);
  await app.run("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  const before = await middle();
  const near = async () => {
    const [is, was] = [await middle(), before].map((m) => m.split(",").map(Number));
    assert.ok(Math.hypot(is[0] - was[0], is[1] - was[1]) < 2, `${is} and not ${was}`);
  };
  await switched(".widen");
  await near();
  // And when that happens while a page is looked at by itself.
  await app.run("document.querySelector(\".page-name [aria-label='单独查看 Page 0']\").click()");
  await app.see(".page-head");
  await switched(".widen");
  await app.key("Escape");
  await app.gone(".page-head");
  await near();
});
