// Answers that come in another order than they were asked for.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lastAsked } from "../src/ui/pane/last-asked.ts";

test("an answer that comes after a later one is left out, for the things that were asked for again only", async () => {
  const waiting = [];
  const ask = lastAsked((key) => new Promise((done) => waiting.push((what) => done(`${key} ${what}`))));
  const first = ask(["", "src"]);
  const second = ask([""]);
  waiting[2]("new");
  assert.deepEqual(await second, [["", " new"]]);
  waiting[0]("old");
  waiting[1]("old");
  assert.deepEqual(await first, [["src", "src old"]]);
});
