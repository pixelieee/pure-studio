// The board: where things stand, what goes with what, and what is taken from a file.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { boardOf } from "../src/main/board-tools.ts";
import { Boards } from "../src/main/boards.ts";
import {
  boardFrom,
  changed,
  changeFrom,
  linesOf,
  moved,
  nextId,
  roomOf,
  roomOfAll,
  shapeAt,
  toldOf,
  wayOf,
  without,
} from "../src/shared/board.ts";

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
    fs.writeFileSync(path.join(dir, "bad.json"), "{");
    assert.deepEqual(await boards.read(of("bad")), []);
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true });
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
  assert.throws(() => changeFrom(BOARD, { shapes: [{ id: "a", kind: "note" }] }), /no shape/);
  assert.throws(() => changeFrom(BOARD, { shapes: [{ id: "d", kind: "box" }] }), /no shape/);
  assert.throws(() => changeFrom(BOARD, { shapes: [{ id: "d", kind: "arrow", from: "a", to: "z" }] }), /d has to join/);
  assert.throws(() => changeFrom(BOARD, { shapes: [arrow("d", "a", "b")], remove: ["b"] }), /d has to join/);
  assert.throws(() => changeFrom(BOARD, { remove: ["z"] }), /no shape "z"/);
});

test("the tools: they draw on the board of their own conversation, and the window hears of what was done only", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "boards-"));
  const heard = [];
  try {
    const boards = new Boards(dir);
    const run = boardOf(
      boards,
      async () => of("mine"),
      (c) => heard.push(c),
    );
    const say = async (name, input = {}) => (await run(name, input))[0].text;
    assert.equal(await say("board_read"), "The board is empty.");
    assert.equal(await say("board_edit", { shapes: [{ id: "a", kind: "box", x: 0, y: 0, text: "A" }] }), 'a: box "A" at 0, 0, 160×72');
    await assert.rejects(say("board_edit", { remove: ["z"] }), /no shape/);
    assert.equal(heard.length, 1);
    assert.equal(await say("board_read"), 'a: box "A" at 0, 0, 160×72');
    assert.deepEqual(await boards.read(of("other")), []);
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
