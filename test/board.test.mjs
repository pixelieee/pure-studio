// The board: where things stand, what goes with what, and what is taken from a file.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Boards } from "../src/main/boards.ts";
import { boardFrom, linesOf, moved, nextId, roomOf, roomOfAll, shapeAt, toldOf, wayOf, without } from "../src/shared/board.ts";

const box = (id, x, y, text = "") => ({ id, kind: "box", x, y, w: 100, h: 60, text });
const arrow = (id, from, to, text = "") => ({ id, kind: "arrow", from: { on: from }, to: { on: to }, text });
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
    assert.deepEqual(await boards.read("one"), []);
    await Promise.all([boards.keep("one", [box("a", 0, 0)]), boards.keep("one", BOARD)]);
    assert.deepEqual(await new Boards(dir).read("one"), BOARD);
    await boards.keep("one", []);
    assert.deepEqual(fs.readdirSync(dir), []);
    assert.throws(() => boards.keep("../one", BOARD), /name of a conversation/);
    fs.writeFileSync(path.join(dir, "bad.json"), "{");
    assert.deepEqual(await boards.read("bad"), []);
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true });
  }
});
