import assert from "node:assert/strict";
import { test } from "node:test";
import { leafOf } from "../src/ui/talk/steps/thought-window.ts";

test("a long thought is laid out from the beginning of a line, and from the same one while words come", () => {
  const line = `${"x".repeat(99)}\n`;
  assert.equal(leafOf(line.repeat(70)), 0);
  assert.equal(leafOf(line.repeat(90)), 4100);
  assert.equal(leafOf(line.repeat(119)), 4100);
  assert.equal(leafOf(line.repeat(125)), 8100);
  assert.equal(leafOf("x".repeat(20_000)), 0);
});
