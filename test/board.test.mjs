// The board: where things stand, what goes with what, and what is taken from a file.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Boards } from "../src/main/board/board-store.ts";
import { boardOf } from "../src/main/board/board-tools.ts";
import { readData } from "../src/main/board/read-data.ts";
import {
  boardFrom,
  changed,
  changeFrom,
  isStill,
  linesOf,
  moved,
  nextId,
  placeFor,
  roomOf,
  roomOfAll,
  shapeAt,
  toldOf,
  wayOf,
  without,
} from "../src/shared/board.ts";
import { byWheel } from "../src/ui/board/view.ts";

const box = (id, x, y, text = "") => ({ id, kind: "box", x, y, w: 100, h: 60, text });
const arrow = (id, from, to, text = "") => ({ id, kind: "arrow", from: { on: from }, to: { on: to }, text });
const of = (session) => ({ task: "t", session });
const BOARD = [box("a", 0, 0, "Sign in"), box("b", 300, 0), arrow("ab", "a", "b", "ok")];

test("an arrow ends at the edges of what it joins, and goes with it", () => {
  assert.deepEqual(wayOf(BOARD, BOARD[2]), [
    { x: 105, y: 30 },
    { x: 295, y: 30 },
  ]);
  const down = moved(BOARD, new Set(["b", "ab"]), -300, 200);
  assert.deepEqual(wayOf(down, down[2]), [
    { x: 50, y: 65 },
    { x: 50, y: 195 },
  ]);
  assert.deepEqual(without(BOARD, new Set(["a"])), [BOARD[1]]);
  assert.equal(wayOf([BOARD[2]], BOARD[2]), null);
});

test("what is under the pointer: the uppermost, and lines within reach", () => {
  assert.equal(shapeAt(BOARD, { x: 50, y: 30 }, 4).id, "a");
  assert.equal(shapeAt(BOARD, { x: 200, y: 33 }, 4).id, "ab");
  assert.equal(shapeAt(BOARD, { x: 200, y: 40 }, 4), undefined);
  assert.equal(shapeAt([...BOARD, box("c", 10, 10)], { x: 50, y: 30 }, 4).id, "c");
});

test("text is broken between words, in Chinese anywhere, and a box grows with it", () => {
  assert.deepEqual(linesOf("one two three", 60), ["one two", "three"]);
  assert.deepEqual(linesOf("登录之后去首页", 60), ["登录之后", "去首页"]);
  assert.deepEqual(linesOf("abcdefghijkl\n\nx", 45), ["abcdef", "ghijkl", "", "x"]);
  assert.equal(roomOf([], box("a", 0, 0, "one two three four five six seven eight nine ten")).h > 60, true);
});

test("the board in words, and new names", () => {
  assert.equal(toldOf(BOARD), 'a: box "Sign in" at 0, 0, 100×60\nb: box at 300, 0, 100×60\nab: arrow a -> b "ok"');
  assert.equal(nextId([box("box1", 0, 0), box("box3", 0, 0)], "box"), "box2");
  assert.deepEqual(roomOfAll(BOARD), { x: 0, y: 0, w: 400, h: 60 });
  assert.equal(roomOfAll([]), null);
});

test("from a file comes only what is a shape", () => {
  const bad = [
    null,
    3,
    { id: "x y", kind: "box" },
    { ...box("n", 0, 0), x: "0" },
    { ...box("far", 1e9, 0) },
    { id: "p", kind: "pen", points: [{ x: 1, y: 1 }] },
  ];
  assert.deepEqual(boardFrom([...BOARD, ...bad, arrow("lost", "a", "nobody"), arrow("self", "self", "a")]), BOARD);
  assert.deepEqual(boardFrom({ shapes: [] }), []);
});

test("a board is kept under the name of its conversation, the last change stays, and an empty one leaves no file", async () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "boards-")), "boards");
  try {
    const boards = new Boards(dir);
    assert.deepEqual(await boards.read(of("one")), []);
    await Promise.all([boards.keep(of("one"), [box("a", 0, 0)]), boards.keep(of("one"), BOARD)]);
    assert.deepEqual(await new Boards(dir).read(of("one")), BOARD);
    await boards.keep(of("one"), []);
    assert.deepEqual(fs.readdirSync(dir), []);
    await assert.rejects(boards.keep(of("../one"), BOARD), /name of a conversation/);
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true });
  }
});

test("a board is written down also while another program reads its file", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
  const file = path.join(dir, "one.json");
  try {
    const boards = new Boards(dir);
    await boards.keep(of("one"), BOARD);
    const reading = fs.openSync(file, "r");
    const rename = fs.promises.rename;
    let refused = 0;
    t.mock.method(fs.promises, "rename", (...to) =>
      rename(...to).catch((e) => {
        // It was read until now.
        if (!refused++) fs.closeSync(reading);
        throw e;
      }),
    );
    await boards.keep(of("one"), [box("a", 5, 5)]);
    if (process.platform === "win32") assert.equal(refused, 1);
    else fs.closeSync(reading);
    assert.equal((await new Boards(dir).read(of("one")))[0].x, 5);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

test("a change by the agent: what it leaves out stays, and what can't be is said and changes nothing", async () => {
  const change = changeFrom(BOARD, {
    shapes: [
      { id: "a", text: "Log in" },
      { id: "c", kind: "box", x: 0, y: 200 },
      { id: "ac", kind: "arrow", from: "a", to: "c" },
    ],
    remove: ["b"],
  });
  const next = changed(BOARD, change);
  assert.deepEqual(
    next.map((s) => s.id),
    ["a", "c", "ac"],
    "the arrow to b went with it",
  );
  assert.deepEqual(next[0], { ...BOARD[0], text: "Log in" });
  assert.deepEqual(next[1], { id: "c", kind: "box", x: 0, y: 200, w: 160, h: 72, text: "" });
  assert.throws(() => changeFrom(BOARD, { shapes: [{ id: "a", kind: "note" }] }), /"a" is a box and stays one/);
  const refused = (shape, why) => assert.throws(() => changeFrom(BOARD, { shapes: [shape] }), { message: why });
  refused({ id: "d", kind: "box" }, 'Shape "d": "x", "y" missing or no number.');
  refused({ id: "d", x: 1, y: 2 }, 'Shape "d": "kind" is missing. It is one of "box", "page", "text", "note", "arrow", "pen".');
  refused({ id: "d", kind: "circle" }, 'Shape "d": "kind" is "circle". It has to be one of "box", "page", "text", "note", "arrow", "pen".');
  refused({ id: "d", kind: "arrow", from: "a" }, 'Shape "d": "to" missing.');
  refused({ id: "d", kind: "pen", points: [] }, 'Shape "d": "points" has to be a list of two or more {x, y}.');
  refused({ id: "d", kind: "page" }, 'Shape "d": "html" is missing or empty.');
  refused("a box", "A shape is an object.");
  assert.throws(() => changeFrom(BOARD, { shapes: [{ id: "d", kind: "arrow", from: "a", to: "z" }] }), /d has to join/);
  assert.throws(() => changeFrom(BOARD, { shapes: [arrow("d", "a", "b")], remove: ["b"] }), /d has to join/);
  assert.throws(() => changeFrom(BOARD, { remove: ["z"] }), /no shape "z"/);
  // A shape that is in one call twice has both changes: the second goes on from the first.
  const page = { id: "p", kind: "page", html: "<h1>Hi</h1><p>small</p>" };
  const twice = [
    { id: "p", replace: [{ old: "Hi", new: "Hello" }] },
    { id: "p", replace: [{ old: "small", new: "large" }] },
  ];
  for (const [board, shapes] of [
    [changed([], changeFrom([], { shapes: [page] })), twice],
    [[], [page, ...twice]],
  ]) {
    const { put } = changeFrom(board, { shapes });
    assert.deepEqual(
      put.map((s) => s.html),
      ["<h1>Hello</h1><p>large</p>"],
    );
  }
  assert.throws(() => changeFrom(BOARD, { page: "<p>one</p>" }), /Nothing was drawn/, "what goes to no place is not taken for done");
});

const page = (id, more = {}) => ({ id, kind: "page", html: "<p>one</p><p>two</p>", ...more });

test("a page is only a look without a script, a field or a link to another page", () => {
  for (const html of ["<button>Add</button>", '<a href="https://pure.test/">Out</a>', '<div class="on">one=1</div>', '<a href="#">Top</a>'])
    assert.equal(isStill(html), true, html);
  for (const html of [
    "<script>x()</script>",
    '<button onclick="x()">Add</button>',
    '<a class="card" href="#detail">Open</a>',
    "<a href=#detail>Open</a>",
    "<input>",
    "<details><summary>More</summary></details>",
  ])
    assert.equal(isStill(html), false, html);
});

test("a page: as large as a window, beside what is there, and told by its name and not by its HTML", () => {
  const draw = (board, ...shapes) => changed(board, changeFrom(board, { shapes }));
  const one = draw([], page("home", { text: "Home" }));
  assert.equal(toldOf(one), 'home: page "Home" at 0, 0, 1280×800, 20 characters of HTML, only a look: a click in it does nothing');
  const places = (board) => board.map((s) => [s.x, s.y]);
  // Three in a row, then the next one, also when they come in one call and with places of the agent's own.
  assert.deepEqual(places(draw(one, page("b", { x: 0, y: 810 }), page("c", { x: 9, y: 9 }), page("d"), page("e"))), [
    [0, 0],
    [1400, 0],
    [2800, 0],
    [0, 1120],
    [1400, 1120],
  ]);
  // It says what belongs together; what stands there already is passed.
  assert.deepEqual(
    places(draw(one, page("b"), page("dark", { below: "home" }), page("more", { below: "home" }), page("far", { beside: "home" }))),
    [
      [0, 0],
      [1400, 0],
      [0, 1120],
      [0, 2240],
      [2800, 0],
    ],
  );
  assert.throws(() => draw(one, page("b", { below: "nobody" })), /"below" has to be the id of a page/);
  assert.deepEqual(places(draw(one, { id: "home", x: 50, y: 60 })), [[50, 60]], "one that is there can be moved");
  assert.deepEqual(places(draw([...one, box("n", 1500, 100)], page("b"))).at(-1), [0, 1120], "not over what stands beside it");
  assert.deepEqual(places(draw([box("n", 0, 0)], page("b"))).at(-1), [0, 380], "below a drawing");
  assert.deepEqual(places(draw([], page("a", { w: 390, h: 844 }), page("b", { w: 390, h: 844 }))), [
    [0, 0],
    [510, 0],
  ]);
  assert.deepEqual(placeFor([], 1, 1), { x: 0, y: 0 });
  assert.deepEqual(boardFrom(JSON.parse(JSON.stringify(one))), one);
  assert.deepEqual(boardFrom([{ ...one[0], html: "" }]), []);
});

test("another screen of a program is as large as its first, so that no gap is left, and is a page without being called one", () => {
  const phone = page("app", { w: 390, h: 844 });
  const more = [
    { id: "add", of: "app", start: "add", beside: "app" },
    { id: "stats", kind: "page", of: "add", start: "stats", beside: "add" },
    { id: "wide", of: "app", start: "wide", w: 800 },
  ];
  const { put } = changeFrom([], { shapes: [phone, ...more] });
  assert.deepEqual(
    put.map((s) => [s.kind, s.x, s.w, s.h]),
    [
      ["page", 0, 390, 844],
      ["page", 510, 390, 844],
      ["page", 1020, 390, 844],
      ["page", 1530, 800, 844],
    ],
  );
});

test("a page has a name whatever the agent left out, and is not lost when it stands beside the list", () => {
  const names = (given) => changeFrom([], given).put.map((s) => s.text);
  assert.deepEqual(names({ shapes: [page("home", { html: "<title>My &amp; yours</title><p>one" })] }), ["My & yours"]);
  // A tip in a drawing is not its title.
  const tip = "<svg><title>May</title></svg><script>bar.innerHTML = `<title>${month}</title>`";
  assert.deepEqual(names({ shapes: [page("sum", { html: tip }), page("sums", { html: `${tip}</script><title>Sums</title>` })] }), [
    "sum",
    "Sums",
  ]);
  assert.deepEqual(names({ shapes: [page("home"), { id: "found", kind: "page", of: "home", start: "search" }] }), ["home", "search"]);
  assert.deepEqual(names(page("home", { text: "Home" })), ["Home"], "a single one without the list around it");
});

test("a page is changed by a few words, each found once, and stays where it is", () => {
  const board = [{ ...page("home"), x: 5, y: 6, w: 400, h: 300, text: "Home" }];
  const change = (replace) => changeFrom(board, { shapes: [{ id: "home", replace }] }).put[0];
  assert.deepEqual(change([{ old: "one", new: "1 $&" }]), { ...board[0], html: "<p>1 $&</p><p>two</p>" });
  assert.throws(() => change([{ old: "three", new: "" }]), /"three" is not in the page/);
  assert.throws(() => change([{ old: "<p>", new: "" }]), /more than once/);
  assert.throws(() => change("one"), /list of \{old, new\}/);
  assert.throws(() => changeFrom([], { shapes: [page("x", { html: "a".repeat(200_001) })] }), /200000 characters/);
});

test("the tools: they draw on the board of their own conversation, and the window hears of what was done only", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
  const heard = [];
  const ran = [];
  try {
    const boards = new Boards(dir);
    const run = boardOf(
      boards,
      async () => of("mine"),
      (c) => heard.push(c),
      (files) => readData(dir, files),
      async (pages) => {
        ran.push(pages);
        return pages.map(({ id }) => ({ id, errors: ["Uncaught Error: no"], text: "two\n rows", stuck: false }));
      },
    );
    const say = async (name, input = {}) => (await run(name, input))[0].text;
    assert.equal(await say("board_read"), "The board is empty.");
    assert.equal(await say("board_edit", { shapes: [{ id: "a", kind: "box", x: 0, y: 0, text: "A" }] }), 'a: box "A" at 0, 0, 160×72');
    await assert.rejects(say("board_edit", { remove: ["z"] }), /no shape/);
    assert.equal(heard.length, 1);
    assert.equal(await say("board_read"), 'a: box "A" at 0, 0, 160×72');
    assert.deepEqual(await boards.read(of("other")), []);
    // The model hears at once of a page in which a click does nothing, and of a tweak that is left out.
    assert.match(
      await say("board_edit", { shapes: [{ ...page("home"), tweaks: [{ name: "Accent", sets: "--accent" }] }] }),
      /home: page .*a click in it does nothing\n\nDrawn without these tweaks:\nhome, "Accent": the page gives --accent no value/,
    );
    const live = { id: "home", replace: [{ old: "<p>one</p>", new: "<input>" }] };
    assert.doesNotMatch(await say("board_edit", { shapes: [live] }), /nothing/);
    await say("board_edit", { shapes: [{ id: "home", replace: [{ old: "<input>", new: "<p>one</p>" }] }] });
    assert.equal(await say("board_read", { page: "home" }), "<p>one</p><p>two</p>");
    await assert.rejects(say("board_read", { page: "a" }), /no page "a"/);
    // And what its data is, of a page that names files; what shows the same program says it no second time.
    fs.writeFileSync(path.join(dir, "sales.csv"), "day,sum\n2026-01-01,5\n2026-01-02,7\n");
    const named = (file) => `<script type="application/json" data-file="${file}"></script>`;
    const shapes = [page("dash", { html: named("sales.csv") + named("no.csv") }), { id: "same", kind: "page", of: "dash", start: "x" }];
    assert.match(
      await say("board_edit", { shapes }),
      /dash: page .*, data from sales\.csv, data from no\.csv\n[\s\S]*\n\ndash gets sales\.csv, 2 rows, the first: \{"day":"2026-01-01","sum":5\}\.\ndash gets an empty list for no\.csv: there is no such file/,
    );
    assert.equal((await say("board_read", { page: "dash" })).includes("2026"), false);
    // It is run with its data, and told of; not again when it only moves.
    assert.deepEqual(
      ran.flat().map((p) => [p.id, p.html.includes('"sum":5')]),
      [
        ["dash", true],
        ["same", true],
      ],
    );
    ran.length = 0;
    await say("board_edit", { shapes: [{ id: "dash", x: 900 }] });
    assert.deepEqual(ran, []);
    assert.match(
      await say("board_edit", { shapes: [{ id: "dash", replace: [{ old: named("no.csv"), new: "<i>new</i>" }] }] }),
      /\n\ndash was run\. Errors:\n- Uncaught Error: no\nIt shows this text: two rows/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

test("a page that the user has changed is not written over as a whole until the agent has seen it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
  try {
    for (const whose of [of("mine"), { task: "t9", session: null }]) {
      let boards = new Boards(dir);
      const again = () => (whose.session ? new Boards(dir) : boards);
      const tools = () =>
        boardOf(
          boards,
          async () => whose,
          () => {},
          async () => [],
          async () => [],
        );
      const say = async (name, input = {}) => (await tools()(name, input))[0].text;
      const draw = (...shapes) => say("board_edit", { shapes });
      await draw({ id: "home", kind: "page", html: "<p>one</p><p>two</p>" }, { id: "late", kind: "page", of: "home", start: "x" });
      const byHand = async (from, to) =>
        boards.keep(
          whose,
          (await boards.read(whose)).map((s) => (s.html ? { ...s, html: s.html.replace(from, to) } : s)),
        );
      // Its place alone is no change of it.
      await boards.keep(
        whose,
        (await boards.read(whose)).map((s) => ({ ...s, x: s.x + 9 })),
      );
      await draw({ id: "home", html: "<p>one</p><p>2</p>" });
      await byHand("one", "ONE");
      boards = again();
      assert.match(await say("board_read"), /home: .*, changed by the user since you last saw it\nlate: [^\n]*begun at "x"$/);
      await assert.rejects(draw({ id: "home", html: "<p>new</p>" }), /The user has changed the page home by hand/);
      // A few words of it can be changed, and it can be put elsewhere; it is still not known as a whole.
      await draw({ id: "home", replace: [{ old: "<p>2</p>", new: "<p>3</p>" }] });
      await draw({ id: "home", x: 40 });
      await assert.rejects(draw({ id: "home", html: "<p>new</p>" }), /by hand/);
      assert.equal(await say("board_read", { page: "home" }), "<p>ONE</p><p>3</p>");
      assert.doesNotMatch(await draw({ id: "home", html: "<p>new</p>" }), /by the user/);
      // What is changed back is as the agent knows it.
      await byHand("new", "old");
      await byHand("old", "new");
      await draw({ id: "home", html: "<p>last</p>" });
      assert.equal("known" in (await boards.read(whose))[0], false);
    }
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

test("a conversation without a name yet keeps its board to itself, and takes it along when it gets one", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
  try {
    const boards = new Boards(dir);
    const [mine, other] = ["t1", "t2"].map((task) => ({ task, session: null }));
    await boards.edit(mine, () => ({ put: [box("a", 0, 0)], remove: [] }));
    assert.deepEqual(await boards.read(other), []);
    assert.deepEqual(fs.readdirSync(dir), []);
    assert.deepEqual(await boards.read({ ...mine, session: "s" }), [box("a", 0, 0)]);
    assert.deepEqual(fs.readdirSync(dir), ["s.json"]);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

test("the board follows two fingers exactly, and a notch of the wheel is a step that one sees", () => {
  // Chromium tells of fingers in many small wheels: -100 ln n px for n times as far apart.
  const apart = (n, steps) => Array.from({ length: steps }, () => byWheel((-100 * Math.log(n)) / steps)).reduce((a, b) => a * b);
  assert.ok(Math.abs(apart(2, 20) - 2) < 1e-9);
  assert.ok(Math.abs(apart(0.25, 40) - 0.25) < 1e-9);
  assert.equal(byWheel(-100), 1.4);
  assert.equal(byWheel(120), 1 / 1.4);
});
