// Where the drops of a swarm stand: none on another, all inside, whatever the width and however many there are.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { order, stepsOf } from "../src/ui/crew/order.ts";
import { DROP, fitted, LEAD, place } from "../src/ui/crew/place.ts";

const cover = ({ x, y }, room, { size, below }) => ({ l: x - room / 2, r: x + room / 2, t: y - size / 2, b: y + size / 2 + below });
const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;

/** Every drop with its words is inside, and clear of the others. */
function stands(p, count, width, name) {
  assert.equal(p.workers.length, count, name);
  const all = [cover(p.lead, LEAD.size, LEAD), ...p.workers.map((w) => cover(w, p.room, DROP))];
  all.forEach((a, i) => {
    assert.ok(a.l >= 0 && a.r <= width && a.t >= 0 && a.b <= p.height, `${name}: ${i} is inside: ${JSON.stringify(a)}, ${p.height}`);
    for (const b of all.slice(i + 1)) assert.ok(apart(a, b), `${name}: ${JSON.stringify([a, b])}`);
  });
}

test("workers side by side stand around the main agent, and none on another", () => {
  for (const width of [284, 380, 460, 720, 1100])
    for (const count of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 16, 30]) {
      const p = place(count, width);
      stands(p, count, width, `${count} in ${width}`);
      assert.equal(p.wires.length, count);
      assert.doesNotMatch(p.wires.map((w) => w.d).join(), /NaN|Infinity/);
    }
});

/** Who waits for whom, by their places. */
const SHAPES = {
  chain: [[], [0], [1], [2]],
  fork: [[], [0], [0], [1, 2], []],
  wide: [[], [], [], [], [], [0, 1, 2, 3, 4], [5], [0, 6]],
  crossed: [[], [], [1], [0], [2, 3], [0]],
};

test("those that build on others stand below them, and each has its wires", () => {
  for (const [name, after] of Object.entries(SHAPES))
    for (const width of [284, 380, 460, 720, 1100]) {
      const p = order(after, width);
      stands(p, after.length, width, `${name} in ${width}`);
      after.forEach((before, i) => {
        for (const d of before) assert.ok(p.workers[d].y < p.workers[i].y, `${name} in ${width}: ${i} below ${d}`);
      });
      assert.deepEqual(
        p.wires.map((w) => `${w.from} ${w.to}`),
        after.flatMap((before, i) => (before.length ? before.map((d) => `${d} ${i}`) : [`-1 ${i}`])),
      );
    }
  assert.equal(stepsOf([[1], [0]]).length, 2, "a circle, which the agent does not make, does not hang");
});

test("a drawing a little too high is made smaller, one much too high is not", () => {
  const draw = (width) => order([[], [], [], [], [0, 1, 2], [4], [4]], width);
  const full = draw(620).height;
  assert.equal(fitted(draw, 620, 0).scale, 1);
  assert.equal(fitted(draw, 620, full).scale, 1);
  const { p, scale } = fitted(draw, 620, full - 40);
  assert.ok(scale < 1 && scale >= 0.8 && p.height * scale <= full - 40, `${scale}`);
  assert.ok(p.workers.every((w) => w.x * scale <= 620));
  assert.equal(fitted(draw, 620, full / 2).scale, 1);
});

test("the button of the main agent is as wide as its place", () => {
  const rule = /\.node:not\(\.card-of\) \{[^}]*\}/.exec(fs.readFileSync("src/ui/css/crew/drops.css", "utf8"))[0];
  assert.match(rule, new RegExp(`width: ${LEAD.size}px`));
});
