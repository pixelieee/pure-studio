import assert from "node:assert/strict";
import { test } from "node:test";
import { cached, fullness, short } from "../src/ui/compose/tokens.ts";

const agent = (context, contextWindow = 200_000) => ({ stats: { context }, contextWindow });

test("counts are short, and never a thousand of a unit", () => {
  const cases = {
    0: "0",
    950: "950",
    1000: "1k",
    18240: "18.2k",
    99940: "99.9k",
    99960: "100k",
    114000: "114k",
    999600: "1M",
    1240000: "1.2M",
  };
  for (const [n, text] of Object.entries(cases)) assert.equal(short(Number(n)), text);
});

test("how full the context is: nothing without its numbers, and at most all of it", () => {
  assert.equal(fullness(null), null);
  assert.equal(fullness(agent(0)), null);
  assert.equal(fullness(agent(5000, null)), null);
  assert.equal(fullness({ contextWindow: 200_000 }), null, "a pure that does not count");
  assert.equal(fullness(agent(114_000)).percent, 57);
  assert.equal(fullness(agent(12)).percent, 1);
  assert.equal(fullness(agent(210_000)).percent, 100);
});

test("after a summary it is what that left, until the next request", () => {
  const packed = { context: 114_000, after: 21_000 };
  assert.deepEqual(fullness(agent(114_000), packed), { used: 21_000, window: 200_000, percent: 11 });
  assert.equal(fullness(agent(24_000), packed).used, 24_000);
});

test("the share from the cache, when it is told", () => {
  assert.equal(cached({ context: 1, input: 1000, cacheRead: 714 }), 71);
  assert.equal(cached({ context: 1, input: 0, cacheRead: 0 }), null);
  assert.equal(cached({ context: 1 }), null);
});
