import assert from "node:assert/strict";
import { test } from "node:test";
import { PLACES, Slosh } from "../src/ui/start/slosh.ts";

/** Always the same small waves. */
const chance = () => {
  let seed = 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
};
const surface = (w) => [...w.surface()].filter((_, i) => i % 2 === 0);
const [left, right] = [0, PLACES - 1];
const run = (w, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) w.step(1 / 60);
};

test("the water stays behind: a tank pulled to the right has it high on the left, then it swings back", () => {
  const w = new Slosh(chance());
  w.push(600, 0);
  run(w, 0.35);
  let s = surface(w);
  assert.ok(s[left] > 8 && s[right] < -8, `${s[left]} ${s[right]}`);
  run(w, 0.75);
  s = surface(w);
  assert.ok(s[left] < -5 && s[right] > 5, `${s[left]} ${s[right]}`);
});

test("a steady speed moves nothing, nor does lifting still water, and a stop swings it the other way", () => {
  const w = new Slosh(() => 0.5);
  run(w, 1);
  w.push(0, -900);
  run(w, 0.8);
  assert.ok(surface(w).every((h) => h === 0) && w.still);
  w.push(-600, 0);
  run(w, 0.35);
  assert.ok(surface(w)[right] > 8 && surface(w)[left] < -8);
});

test("long waves run faster than short ones, so the same pull twice looks different", () => {
  const w = new Slosh(chance());
  w.push(900, 0);
  run(w, 0.4);
  const first = surface(w);
  run(w, 1);
  w.push(900, 0);
  run(w, 0.4);
  const apart = Math.max(...surface(w).map((h, i) => Math.abs(h - first[i])));
  assert.ok(apart > 4, `${apart}`);
});

test("a window pulled by jerks makes waves, but the water does not tremble", () => {
  const w = new Slosh(chance());
  const seen = [];
  let speed = 0;
  // Its place is known at every other frame only: now it stands, now it goes twice as fast.
  for (let n = 0; n < 240; n++) {
    const next = n % 60 < 12 && n % 2 ? (n % 120 < 60 ? 6000 : -6000) : 0;
    const smooth = speed + (next - speed) * 0.37;
    w.push(smooth - speed, 0);
    speed = smooth;
    w.step(1 / 60);
    seen.push(surface(w));
  }
  let [jerk, bumps, count] = [0, 0, 0];
  for (let n = 1; n < seen.length - 1; n++)
    for (let i = 1; i < PLACES - 1; i++) {
      jerk += (seen[n + 1][i] - 2 * seen[n][i] + seen[n - 1][i]) ** 2;
      if ((seen[n][i] - seen[n][i - 1]) * (seen[n][i + 1] - seen[n][i]) < 0) bumps++;
      count++;
    }
  assert.ok(Math.max(...seen.flat()) > 40);
  assert.ok(Math.sqrt(jerk / count) < 1, `${Math.sqrt(jerk / count)} px a frame`);
  assert.ok(bumps / seen.length < 6, `${bumps / seen.length} bumps`);
});

test("high waves have sharp crests and wide troughs", () => {
  const w = new Slosh(() => 0.5);
  w.push(2600, 0);
  run(w, 0.3);
  const s = surface(w);
  assert.ok(Math.max(...s) > 1.1 * -Math.min(...s), `${Math.max(...s)} ${Math.min(...s)}`);
});

test("walls that suddenly stand further apart let the water fall to both sides", () => {
  const w = new Slosh(() => 0.5);
  w.resize(1800, true);
  run(w, 0.25);
  let s = surface(w);
  assert.ok(s[PLACES / 2] > 8 && s[left] < -8 && s[right] < -8, `${s[left]} ${s[PLACES / 2]}`);
  run(w, 0.75);
  s = surface(w);
  assert.ok(s[left] > 4 && Math.abs(s[left] - s[right]) < 1);
});

test("no water is lost, none is thrown out, and in the end it is still", () => {
  const w = new Slosh(chance());
  for (let i = 0; i < 40; i++) {
    w.push(i % 2 ? 9000 : -8000, i % 5 ? 0 : 5000);
    w.resize(i % 3 ? 460 : 2400);
    run(w, 0.1);
    const s = surface(w);
    assert.ok(s.every((h) => Math.abs(h) <= 120));
    assert.ok(Math.abs(s.reduce((a, b) => a + b, 0)) < 1);
  }
  run(w, 25);
  assert.ok(w.still);
});
