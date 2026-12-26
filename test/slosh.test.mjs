import assert from "node:assert/strict";
import { test } from "node:test";
import { CELLS, Slosh } from "../src/ui/slosh.ts";

const surface = (w) => [...w.surface()];
const [left, middle, right] = [0, CELLS / 2, CELLS - 1];
const run = (w, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) w.step(1 / 60);
};

test("the water stays behind: a tank pulled to the right has it high on the left, then it swings back", () => {
  const w = new Slosh();
  w.push(400);
  run(w, 0.4);
  assert.ok(surface(w)[left] > 3 && surface(w)[right] < -3, `${surface(w)[left]} ${surface(w)[right]}`);
  assert.ok(Math.abs(surface(w)[middle]) < 1);
  // A wave needs 2 × 1000 px / 900 px a second to go there and back.
  run(w, 1.1);
  assert.ok(surface(w)[left] < -2 && surface(w)[right] > 2, `${surface(w)[left]} ${surface(w)[right]}`);
});

test("a steady speed moves nothing, and stopping swings the water the other way", () => {
  const w = new Slosh();
  run(w, 1);
  assert.ok(w.still);
  w.push(-400);
  run(w, 0.4);
  assert.ok(surface(w)[right] > 3 && surface(w)[left] < -3);
});

test("no water is lost, none is thrown out, and in the end it is still", () => {
  const w = new Slosh();
  for (let i = 0; i < 40; i++) {
    w.push(i % 2 ? 9000 : -8000);
    w.resize(i % 3 ? 460 : 2400);
    run(w, 0.1);
    assert.ok(surface(w).every((h) => Math.abs(h) <= 34));
  }
  w.resize(1000);
  run(w, 4);
  assert.ok(Math.abs(surface(w).reduce((a, b) => a + b, 0)) < 5);
  run(w, 16);
  assert.ok(w.still);
});
