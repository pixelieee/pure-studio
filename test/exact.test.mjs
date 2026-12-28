// Text the user decides about: nothing in it is out of sight.
import assert from "node:assert/strict";
import { test } from "node:test";
import { exact, exactLine, plainName } from "../src/ui/parts/exact.ts";

test("what can't be seen is written out, and what can stays as it is", () => {
  for (const same of ["npm test -- --watch\n\tls", "整理　文件 “好”", "é ü ß ✓ 👍 ❤\ufe0f", "C:\\a b\\c.ts"])
    assert.equal(exact(same), same);
  const unseen = [
    "\u200b",
    "\u200d",
    "\u202e",
    "\u2066",
    "\u3164",
    "\u115f",
    "\u2800",
    "\u034f",
    "\u00a0",
    "\u2028",
    "\u001b",
    "\u0008",
    "\ufeff",
    "\u{e0061}",
    "a\ufe0f",
  ];
  for (const ch of unseen) assert.match(exact(`x${ch}y`), /^xa?\\u\{[0-9a-f]+\}y$/, JSON.stringify(ch));
  assert.equal(exact("a\rb"), "a\\rb");
  assert.equal(exactLine("A=1\nB=2"), "A=1\\nB=2");
});

test("a name keeps its letters and loses what breaks the line or turns it round", () => {
  for (const same of ["修好登录 👨‍👩‍👧", "é ü ß — C:\\a b", "नमस्ते क्‍ष"]) assert.equal(plainName(same), same);
  assert.equal(plainName("one\r\ntwo\tthree\u0007"), "one two three");
  assert.equal(plainName("\u202egnp.exe\u2066 x\u2028y"), "gnp.exe  x y");
});
