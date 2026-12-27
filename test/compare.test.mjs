// Two texts line by line: the way from one to the other, and what of it is shown.
import assert from "node:assert/strict";
import { test } from "node:test";
import { brief, compare } from "../src/ui/review/compare.ts";

const SIGN = { same: " ", add: "+", del: "-" };
const told = (rows) => rows.map((r) => (r.kind === "gap" ? `~${r.hidden}` : `${SIGN[r.kind]}${r.line}${r.text}`)).join(" ");

/** How many lines two texts have in common at most, in order. */
function common(a, b) {
  let row = Array(b.length + 1).fill(0);
  for (const x of a) {
    const next = [0];
    for (const [j, y] of b.entries()) next.push(x === y ? row[j] + 1 : Math.max(row[j + 1], next[j]));
    row = next;
  }
  return row.at(-1);
}

test("of a text written anew only the lines that are other are named, by the numbers they have", () => {
  assert.equal(told(compare([..."abcd"], [..."axcde"])), " 1a -2b +2x  3c  4d +5e");
  assert.equal(told(compare([], [..."ab"])), "+1a +2b");
  assert.equal(told(compare([..."ab"], [])), "-1a -2b");
  assert.equal(told(compare([..."ab"], [..."ab"])), " 1a  2b");
});

test("each line of both texts is there once and in order, and no more goes and comes than has to", () => {
  // The same numbers each time.
  let seed = 7;
  const next = (n) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  for (let round = 0; round < 400; round++) {
    const make = () => Array.from({ length: next(14) }, () => "abc"[next(3)]);
    const [old, now] = [make(), make()];
    const rows = compare(old, now);
    const side = (gone) => rows.filter((r) => r.kind !== gone).map((r) => r.text);
    assert.deepEqual([side("add"), side("del")], [old, now]);
    assert.equal(rows.filter((r) => r.kind === "same").length, common(old, now), `${old} | ${now}`);
    assert.ok(rows.every((r) => (r.kind === "del" ? old : now)[r.line - 1] === r.text));
  }
});

test("two long texts with nothing in common go and come as a whole, at once", () => {
  const long = (name) => Array.from({ length: 20000 }, (_, i) => `${name} ${i}`);
  const rows = compare(long("old"), long("new"));
  assert.deepEqual([rows.length, rows[0].kind, rows.at(-1).kind], [40000, "del", "add"]);
});

test("what is far from a change is counted, not shown", () => {
  const old = Array.from({ length: 30 }, (_, i) => `l${i}`);
  const now = old.with(10, "x").with(28, "y");
  assert.equal(
    told(brief(compare(old, now))),
    "~7  8l7  9l8  10l9 -11l10 +11x  12l11  13l12  14l13 ~11  26l25  27l26  28l27 -29l28 +29y  30l29",
  );
  assert.deepEqual(brief(compare(old, old)), [{ kind: "gap", hidden: 30 }]);
});
