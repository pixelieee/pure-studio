// A long call is seen while the agent writes it, from pieces of JSON that is not whole.
import assert from "node:assert/strict";
import { test } from "node:test";
import { long, telling, writeOn, writtenAs } from "../src/ui/talk/steps/streaming-call.ts";
import { translator } from "../src/ui/words.ts";

const BOARD = "mcp__pure_studio_board__board_edit";
/** As it comes in pieces of `size` letters. */
const written = (tool, json, size) => {
  let w;
  for (let i = 0; i < json.length; i += size) w = writeOn(w, 0, tool, json.slice(i, i + size));
  return w;
};
const zh = translator("zh");

test("however it is cut into pieces, the name, the text and its lines are the same", () => {
  const html = '<p class="a">\u4e00 "text": \\n</p>\n<script>\n  a = { text: "no" };\n</script>';
  const json = JSON.stringify({ shapes: [{ id: "home", kind: "page", text: '主"界面"', html }] }).replace("一", "\\u4e00");
  for (const size of [1, 2, 3, 7, 1000]) {
    const w = written(BOARD, json, size);
    assert.deepEqual([w.what, w.text, w.lines], ['主"界面"', html, 4], `pieces of ${size}`);
    assert.deepEqual(writtenAs(w, zh), ["正在写入白板", '主"界面"']);
  }
});

test("of several pages it is the one that is written now, and a change is called so", () => {
  const json = JSON.stringify({
    shapes: [
      { id: "a", text: "甲", html: "<p>" },
      { id: "b", text: "乙", replace: [{ old: "x", new: "one\ntwo" }] },
    ],
  });
  const w = written(BOARD, json, 5);
  assert.deepEqual([w.what, w.text], ["乙", "one\ntwo"]);
  assert.deepEqual(writtenAs(w, zh), ["正在修改白板", "乙"]);
  assert.equal(w.lines, 4);
});

test("a file is told by its path; a short call is not shown, and one of another tool has no name", () => {
  const file = written("write", JSON.stringify({ path: "src/a.ts", content: "a\n".repeat(20) }), 4);
  assert.deepEqual([...writtenAs(file, zh), long(file)], ["正在写入文件", "src/a.ts", true]);
  assert.equal(long(written("write", '{"path":"a.ts","content":"a"}', 4)), false);
  assert.equal(long(undefined), false);
  assert.deepEqual(writtenAs(written("shell", JSON.stringify({ command: "x".repeat(400) }), 9), zh), ["正在编写命令", ""]);
});

test("of two files that are written at the same time the later one is followed, and they do not mix", () => {
  const [one, two] = ["a", "b"].map((name) => JSON.stringify({ path: `${name}.ts`, content: `${name}\n`.repeat(9) }));
  let w;
  for (let i = 0; i < one.length; i += 5) {
    w = writeOn(w, 0, "write", one.slice(i, i + 5));
    w = writeOn(w, 1, "write", two.slice(i, i + 5));
  }
  assert.deepEqual([w.what, w.text], ["b.ts", "b\n".repeat(9)]);
});

test("a file or a command is told of from its first letter, other calls only when they are long, a list never", () => {
  const begun = (tool, text = "{") => telling(written(tool, text, 9));
  assert.deepEqual([begun("shell"), begun("write"), begun("mcp__pure_studio_board__board_edit")], [true, true, true]);
  assert.deepEqual([begun("read"), begun("mcp__pure_studio_board__board_read"), begun("checklist")], [false, false, false]);
  assert.equal(begun("mcp__a__b", JSON.stringify({ body: "x".repeat(400) })), true);
  assert.equal(begun("checklist", JSON.stringify({ steps: "x".repeat(400) })), false);
});
