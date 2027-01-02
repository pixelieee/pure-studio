// Pages of the board shown one after the other on the whole screen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { placeOfStage } from "../src/main/board/stage-place.ts";
import { filling, slidesWith, timeOf, turnedTo } from "../src/ui/board/present/slides.ts";
import { agent, app, openShared, project, start } from "./shared.mjs";
import { openApp } from "./window.mjs";

openShared();

test("the slides are the pages of one size, in the order they are read", () => {
  const at = (id, x, y, w = 1920) => ({ id, x, y, w, h: 1080 });
  const pages = [at("c", 0, 1300), at("b", 2000, 20), at("a", 0, 0), at("phone", 4000, 0, 390)];
  assert.deepEqual(
    slidesWith(pages, "b").map((p) => p.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(slidesWith(pages, "gone"), []);
});

test("keys lead on, back, and to either end, and never past it", () => {
  assert.deepEqual(
    ["ArrowRight", " ", "PageUp", "Home", "End", "x"].map((k) => turnedTo(k, 1, 4)),
    [2, 2, 0, 0, 3, undefined],
  );
  assert.equal(turnedTo("ArrowLeft", 0, 4), undefined);
  assert.equal(turnedTo("ArrowRight", 3, 4), undefined);
  assert.deepEqual(filling({ w: 1000, h: 500 }, 2000, 1500), { scale: 2, x: 0, y: 250 });
});

const SLIDE = (name, more = "") => `<!doctype html><title>${name}</title><body style="margin:0;background:#123"><h1>${name}</h1>${more}`;
const seen = `document.querySelector(".stage iframe:not(.comes)")?.title`;
const count = `document.querySelector(".stage-acts > span")?.textContent`;

test("a page is presented with those after it, by keys and by clicks, and Escape ends it", async () => {
  const shapes = [
    { id: "one", kind: "page", w: 1600, h: 900, html: SLIDE("One") },
    { id: "two", kind: "page", w: 1600, h: 900, html: SLIDE("Two", "<button>Press</button><script>let n = 0</script>") },
    { id: "three", kind: "page", w: 1600, h: 900, html: SLIDE("Three") },
    { id: "phone", kind: "page", w: 390, h: 844, html: SLIDE("Phone") },
  ];
  await start(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
  await app.until("the pages are drawn", () => app.run(`document.querySelectorAll(".page-name").length === 4`));
  await app.run(`void document.querySelector(".board").focus()`);
  await app.key("F5");
  await app.is(seen, "One");
  await app.is(count, "1 / 3");
  await app.key("ArrowRight");
  await app.is(seen, "Two");
  await app.key("End");
  await app.is(seen, "Three");
  // There is none after it.
  await app.key("ArrowRight");
  await app.key("Home");
  await app.is(seen, "One");
  // A click on a page with nothing to use in it goes on.
  await app.run(`void document.querySelector(".stage").click()`);
  await app.is(seen, "Two");
  await app.is(`document.querySelector(".stage iframe").inert`, false);
  await app.key("Escape");
  await app.gone(".stage");
  await app.is(`document.activeElement.className.startsWith("board ")`, true);
});

test("from a page that is looked at by itself, and back to the one that was shown last", async () => {
  await app.run(`void document.querySelector("[aria-label='单独查看 One']").click()`);
  await app.see(".page-head .leads-back", "One");
  await app.run(`void document.querySelector(".page-head [aria-label='放映']").click()`);
  await app.click(".menu .entry", "从此页放映");
  await app.is(seen, "One");
  await app.key("ArrowRight");
  await app.is(seen, "Two");
  await app.run(`void document.querySelector(".stage-acts [aria-label^='结束放映']").click()`);
  await app.gone(".stage");
  await app.see(".page-head .leads-back", "Two");
});

test("what the speaker says to a page is written beside it, and the agent is told", async () => {
  await app.run(`void document.querySelector(".page-head [aria-label='放映']").click()`);
  await app.click(".menu .entry", "演讲备注");
  await app.see(".notes .about-part", "演讲备注");
  await app.run(`void document.querySelector(".notes textarea").focus()`);
  await app.call("Input.insertText", { text: "Say hello first." });
  await app.is(`document.querySelector(".notes textarea").value`, "Say hello first.");
  // The card stays for the next page, which has none.
  await app.run(`void document.querySelector(".page-turn [aria-label^='下一页']").click()`);
  await app.is(`document.querySelector(".notes textarea").value`, "");
  await app.run(`void document.querySelector(".page-turn [aria-label^='上一页']").click()`);
  await app.is(`document.querySelector(".notes textarea").value`, "Say hello first.");
});

test("the speaker sees the notes, the next page and the time, and the audience the page alone", async () => {
  await app.click(".notes .pick", "演讲者视图");
  await app.see(".presenter-turn", "2 / 3");
  await app.see(".presenter-beside p", "Say hello first.");
  await app.is(`[...document.querySelectorAll(".slide-look iframe")].map((f) => f.title).join()`, "Two,Three");
  const stage = await app.page("about:blank");
  await app.until("the audience sees it", async () => (await stage.run(seen)) === "Two");
  assert.equal(await stage.run("document.body.innerText.trim()"), "");
  await app.key("ArrowRight");
  await app.see(".presenter-beside h6", "最后一页");
  await app.until("the audience sees the next", async () => (await stage.run(seen)) === "Three");
  // Whoever closes the window of the audience has ended it.
  await stage.run("void window.close()").catch(() => {});
  await app.gone(".presenter");
  await app.see(".page-head .leads-back", "Three");
});

test("the audience is on the other screen, and without one in a window of the same", () => {
  const at = (id, x, width = 1000) => ({ id, bounds: { x, y: 0, width, height: 800 }, workArea: { x, y: 0, width, height: 760 } });
  assert.deepEqual(placeOfStage([at(1, 0), at(2, 1000, 1920)], at(1, 0)), { x: 1000, y: 0, width: 1920, height: 800, whole: true });
  assert.deepEqual(placeOfStage([at(1, 0)], at(1, 0)), { x: 200, y: 211, width: 600, height: 338, whole: false });
  assert.deepEqual([timeOf(187_000), timeOf(3_765_900)], ["3:07", "1:02:45"]);
});

// It would cover the screen of whoever runs the tests, so only the machines of the checks do this.
test("it takes the whole screen, without the buttons of the window, and is over when that is left", {
  skip: !process.env.GITHUB_ACTIONS && "takes the screen",
}, async () => {
  let corner = "";
  const own = await openApp({ agent, inspect: true, settings: { projects: [project], lang: "zh" } });
  try {
    await own.main(
      `void process.mainModule.require("electron").session.defaultSession.setPermissionRequestHandler((_page, _what, answer) => answer(true))`,
    );
    // In the shape of the screen, so that nothing is left beside them.
    const { w, h } = await own.run("({ w: screen.width, h: screen.height })");
    const shapes = ["One", "Two"].map((n) => ({ id: n, kind: "page", w, h, html: SLIDE(n) }));
    await own.type(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
    await own.key("Enter");
    await own.until("the pages are drawn", () => own.run(`document.querySelectorAll(".page-name").length === 2`));
    await own.run(`void document.querySelector(".board").focus()`);
    await own.key("F5");
    await own.is(seen, "One");
    await own.is(`document.fullscreenElement?.classList.contains("stage")`, true);
    // All of the corner where the window has its buttons is the slide's own colour, as it is on the screen.
    await own.until("the corner is the slide's", async () => {
      corner = await own.main(`process.mainModule.require("electron").desktopCapturer
        .getSources({ types: ["screen"], thumbnailSize: { width: ${w}, height: ${h} } })
        .then(([screen]) => {
          const all = screen.thumbnail.crop({ x: ${w - 140}, y: 0, width: 140, height: 40 }).toBitmap();
          const colours = {};
          for (let i = 0; i < all.length; i += 4) {
            const c = [all[i + 2], all[i + 1], all[i]].join();
            colours[c] = (colours[c] ?? 0) + 1;
          }
          return JSON.stringify(Object.entries(colours).sort((a, b) => b[1] - a[1]).slice(0, 6));
        })`);
      return JSON.parse(corner).length === 1 && corner.includes('"17,34,51"');
    });
    await own.key("ArrowRight");
    await own.is(seen, "Two");
    await own.run(`void document.exitFullscreen()`);
    await own.gone(".stage");
  } catch (e) {
    throw new Error(`${e.message}\nin the corner: ${corner}`);
  } finally {
    await own.close();
  }
});
