// What in the message box is taken for the beginning of a file's name, and what is put in its place.
import assert from "node:assert/strict";
import { test } from "node:test";
import { endOf, mention, tokenAt } from "../src/ui/compose/token.ts";

const at = (text) => {
  const caret = text.indexOf("|");
  return tokenAt(text.replace("|", ""), caret);
};

test("a file is named after a sign that begins a word, and by what stands before the caret", () => {
  assert.deepEqual(at("@|"), { sign: "@", start: 0, text: "" });
  assert.deepEqual(at("look at @src/a|.ts now"), { sign: "@", start: 8, text: "src/a" });
  assert.deepEqual(at("one\n@b|"), { sign: "@", start: 4, text: "b" });
  assert.deepEqual(at("看看@配置|"), { sign: "@", start: 2, text: "配置" }, "Chinese has no spaces");
  assert.deepEqual(at("（@a|"), { sign: "@", start: 1, text: "a" });
  for (const text of ["me@home|", "a.b-c@d|", "lib/@scope|", "@a b|", "|@a", "none|"]) assert.equal(at(text), null, text);
});

test("a command is what stands after a slash at the start of the message; a path is none", () => {
  assert.deepEqual(at("/|"), { sign: "/", start: 0, text: "" });
  assert.deepEqual(at("/计划|"), { sign: "/", start: 0, text: "计划" });
  for (const text of ["a /|", " /|", "/src/|", "/src/a.ts|", "/btw which|", "|/"]) assert.equal(at(text), null, text);
  assert.equal(at("/btw @src/a|").sign, "@");
});

test("what is chosen takes the place of the whole word, and of the space after it", () => {
  const put = (text) => {
    const caret = text.indexOf("|");
    const plain = text.replace("|", "");
    const token = tokenAt(plain, caret);
    return `${plain.slice(0, token.start)}${mention("x.ts")} ${plain.slice(endOf(plain, token))}`;
  };
  assert.equal(put("see @st|"), "see @x.ts ");
  assert.equal(put("see @st|ore.ts now"), "see @x.ts now");
  assert.equal(put("看@st|里的"), "看@x.ts 里的");
  assert.equal(mention("my docs/a.md"), '@"my docs/a.md"');
});
