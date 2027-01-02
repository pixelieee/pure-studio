// What was used, by day and by model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { byDay, byModel, ceiling } from "../src/ui/settings/usage/sums.ts";

const row = (day, model, input, output = 0) => ({
  ...(day && { day }),
  ...(model && { provider: "p", model }),
  input,
  output,
  cacheRead: 0,
});

test("every day of the range is there, also those without use, over the end of a month", () => {
  const rows = [
    row("2026-12-31", "a", 5, 1),
    row("2026-12-31", "b", 4),
    row("2027-01-02", "a", 1),
    row("2026-12-01", "a", 9),
    row("", "a", 7),
  ];
  const days = byDay(rows, 4, new Date(2027, 0, 2, 23, 59));
  assert.deepEqual(
    days.map((d) => [d.day, d.input, d.output]),
    [
      ["2026-12-30", 0, 0],
      ["2026-12-31", 9, 1],
      ["2027-01-01", 0, 0],
      ["2027-01-02", 1, 0],
    ],
  );
});

test("a model counts over all days, the most used first; what has no day is left out", () => {
  const rows = [
    row("2026-12-31", "a", 5),
    row("2026-12-30", "b", 8),
    row("2026-12-30", "a", 4),
    row("", "c", 99),
    row("2026-12-30", "", 1),
  ];
  assert.deepEqual(
    byModel(rows).map((m) => [m.model, m.input]),
    [
      ["a", 9],
      ["b", 8],
      ["", 1],
    ],
  );
});

test("the top of the drawing is a number that is easy to read", () => {
  assert.deepEqual([0, 1, 3, 180, 200, 201, 999_999].map(ceiling), [1, 1, 5, 200, 200, 500, 1_000_000]);
});
