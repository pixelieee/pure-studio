// Text the user decides about: nothing in it is out of sight.
import assert from "node:assert/strict";
import { test } from "node:test";
import { exact, exactLine } from "../src/ui/parts/exact.ts";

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
