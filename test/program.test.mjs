// Pages that are one program: each shows it begun at a screen of its own, and follows the one that holds it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boardFrom, changed, changeFrom, toldOf } from "../src/shared/board.ts";
import { apart, begunAt, boxed, single } from "../src/shared/program.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

/** Two screens, and one number that both show. */
const COUNTS = `<!doctype html><html lang="en"><body style="margin:0"><button id="go" style="position:absolute;left:0;top:0;width:200px;height:80px"></button><p id="said" style="position:absolute;top:100px"></p><script>
let screen = document.documentElement.dataset.start || "home", n = 0;
const draw = () => { go.textContent = screen === "home" ? "to today" : "to home"; said.textContent = screen + " " + n; parent.postMessage({ screen, n }, "*"); };
go.onclick = () => { n++; screen = screen === "home" ? "today" : "home"; draw(); };
addEventListener("mousemove", () => parent.postMessage({ feels: true }, "*"));
draw();
</script></body></html>`;
const drawn = (board, shapes) => changed(board, changeFrom(board, { shapes }));
const page = (board, id) => board.find((s) => s.id === id);

test("the screen it begins at stands at the root, whatever the page begins with", () => {
  assert.equal(begunAt('<!doctype html><html lang="en"><p>', "a"), '<!doctype html><html data-start="a" lang="en"><p>');
  assert.equal(begunAt('<html data-start="old">', 'a"b&'), '<html data-start="a&quot;b&amp;">');
  assert.equal(begunAt("<p>one", "a"), '<html data-start="a"><p>one');
  assert.equal(begunAt("<!doctype html><p>", "$1"), '<!doctype html><html data-start="$1"><p>');
});

test("a page shows the program of another one, follows it, and keeps it when that one goes", () => {
  let board = drawn(
    [],
    [
      { id: "home", kind: "page", text: "Home", html: COUNTS },
      { id: "today", kind: "page", text: "Today", of: "home", start: "today", beside: "home" },
      // One of a page that shows a program itself shows the same one.
      { id: "late", kind: "page", text: "Late", of: "today", start: "late" },
    ],
  );
  assert.equal(page(board, "today").html, begunAt(COUNTS, "today"));
  assert.equal(page(board, "late").of, "home");
  assert.match(toldOf(board), /today: page "Today" .* the program of home begun at "today"/);
  board = drawn(board, [{ id: "home", replace: [{ old: "to today", new: "go on" }] }]);
  assert.match(page(board, "today").html, /go on/);
  // Nothing that is the same is another one, so that nothing runs anew for it.
  const same = drawn(board, [{ id: "note", kind: "note", x: 0, y: 900, text: "hi" }]);
  assert.equal(page(same, "today"), page(board, "today"));
  assert.deepEqual(boardFrom(JSON.parse(JSON.stringify(board))), board);
  assert.throws(() => drawn(board, [{ id: "today", replace: [{ old: "go on", new: "x" }] }]), /shows the program of home: change it there/);
  assert.throws(() => drawn(board, [{ id: "x", kind: "page", of: "note" }]), /has to be the id of another page/);
  assert.throws(() => drawn(board, [{ id: "home", of: "today" }]), /has to be the id of another page/);
  // A page that was one by itself can become one of them, and the other way round.
  const alone = drawn(board, [{ id: "late", html: "<p>mine" }]);
  assert.deepEqual([page(alone, "late").of, page(alone, "late").html], [undefined, "<p>mine"]);
  assert.equal(page(drawn(alone, [{ id: "late", of: "home", start: "z" }]), "late").start, "z");
  const left = changed(board, { put: [], remove: ["home"] });
  assert.deepEqual([page(left, "today").of, page(left, "today").html], [undefined, page(board, "today").html]);
});

test("pages that lead to one another without a program in common are told of", () => {
  const board = drawn(
    [],
    [
      { id: "home", kind: "page", html: '<a href="#today">Today</a>' },
      { id: "today", kind: "page", html: "<button onclick=\"location.hash = '#home'\">Back</button>" },
      { id: "alone", kind: "page", html: '<a href="#today">down</a><h2 id="today">Today</h2>' },
    ],
  );
  assert.deepEqual(apart(board), ["home", "today"]);
  assert.deepEqual(apart(drawn(board, [{ id: "today", of: "home", start: "today" }])), []);
});

test("a program with several screens of which the board shows one is told of", () => {
  const board = drawn(
    [],
    [
      { id: "home", kind: "page", html: "<script>show('home')</script>" },
      { id: "logo", kind: "page", html: "<h1>Logo</h1>" },
    ],
  );
  assert.deepEqual(single(board), ["home"]);
  assert.deepEqual(single(drawn(board, [{ id: "today", kind: "page", of: "home", start: "today" }])), []);
});

test("each is the whole program in its own place: the user goes through its screens and never leaves it", async () => {
  const place = { kind: "page", w: 400, h: 300 };
  await app.run("window.told = []; addEventListener('message', (e) => told.push(e.data))");
  await start(
    `browse! ${JSON.stringify([
      [
        "board_edit",
        {
          shapes: [
            { ...place, id: "home", text: "Home", html: COUNTS },
            { ...place, id: "today", text: "Today", of: "home", start: "today" },
          ],
        },
      ],
    ])}`,
  );
  await app.see(".end");
  // At rest each shows its own screen.
  const words =
    "[...document.querySelectorAll('.a-page iframe:not(.works)')].map((f) => f.contentDocument?.getElementById('said')?.textContent).join()";
  await app.is(words, "home 0,today 0");
  await app.click(".page-name [aria-label='运行页面 Today']");
  await app.see("iframe.works");
  const press = async (...types) => {
    const [x, y, by] = await app.run(
      "((f) => (({ x, y, width }) => [x, y, width / f.offsetWidth])(f.getBoundingClientRect()))(document.querySelector('iframe.works'))",
    );
    for (const type of types)
      await app.call("Input.dispatchMouseEvent", {
        type,
        x: x + 60 * by,
        y: y + 40 * by,
        ...(type !== "mouseMoved" && { button: "left", clickCount: 1 }),
      });
  };
  await app.until("the page feels the mouse", async () => {
    await press("mouseMoved");
    return app.run("told.some((t) => t.feels)");
  });
  for (const now of ['{"screen":"home","n":1}', '{"screen":"today","n":2}']) {
    await press("mousePressed", "mouseReleased");
    await app.is("JSON.stringify(told.filter((t) => t.screen).at(-1))", now);
  }
  await app.is("[...document.querySelectorAll('iframe.works')].map((f) => f.title).join()", "Today");
  await app.is("document.querySelectorAll('.page-name [aria-label^=返回]').length", 0);
});

test("a page that calls up a box of the browser is told, and one that has made its own is not", () => {
  const told = (html, more = {}) => boxed([{ id: "p", kind: "page", x: 0, y: 0, w: 1, h: 1, text: "", html, ...more }]);
  assert.deepEqual(told("<script>const name = prompt('Name')</script>"), ["p"]);
  assert.deepEqual(told("<button onclick=\"if (window.confirm('Sure?')) go()\">"), ["p"]);
  assert.deepEqual(told("<script>function confirm(q) { box.show(q) } confirm('Sure?'); ui.alert('x')</script>"), []);
  assert.deepEqual(told("<script>alert(1)</script>", { of: "q", start: "" }), [], "it is told where the program is");
});
