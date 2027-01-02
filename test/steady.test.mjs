import assert from "node:assert/strict";
import { test } from "node:test";
import { onward } from "../src/ui/talk/prose/smooth-stream.ts";
import { glide } from "../src/ui/talk/scroll/auto-scroll.ts";

test("a burst of text comes out over several frames, and all of it", () => {
  const lengths = [];
  let shown = 100;
  while (shown < 160 && lengths.length < 100) {
    shown = onward(shown, 160, 30);
    lengths.push(shown);
  }
  assert.equal(shown, 160);
  assert.ok(lengths.length > 5 && lengths.length < 40, String(lengths.length));
  assert.ok(lengths[0] < 120, "not all at once");
});

test("the way to the end changes its speed by degrees when the end moves on, and never goes past it", () => {
  let on = { at: 0, speed: 0 };
  let end = 40;
  let most = 0;
  for (let i = 0; i < 200; i++) {
    if (i === 6 || i === 20) end += 60; // another line or two
    const next = glide(on.at, on.speed, end, 16);
    most = Math.max(most, Math.abs(next.speed - on.speed) * 16);
    assert.ok(next.at >= on.at - 1e-9 && next.at <= end + 1e-9);
    on = next;
  }
  assert.ok(end - on.at < 0.5);
  assert.ok(most < 6, String(most));
});
