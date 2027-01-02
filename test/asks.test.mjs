// What the app itself asks: who gets the answer, and when nobody waits for one any more.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Asks } from "../src/main/agent/own-asks.ts";

const TAB = { kind: "tab", page: "web 1", title: "A", url: "http://a.test/" };
const never = new AbortController().signal;
let told;
let asks;
beforeEach(() => {
  told = [];
  asks = new Asks((news) => told.push(news.kind === "ask" ? news.ask.id : `${news.id} over`) > 0);
});

test("calls about the same thing are one question, and all go on with its answer", async () => {
  const [one, two, other, task] = [
    asks.ask("a", TAB, never, "web 1"),
    asks.ask("a", TAB, never, "web 1"),
    asks.ask("a", TAB, never),
    asks.ask("b", TAB, never, "web 1"),
  ];
  assert.deepEqual(told, ["own 1", "own 2", "own 3"]);
  asks.settle("own 1", { allow: false, reason: "later" });
  asks.settle("own 1", { allow: true });
  assert.deepEqual(await Promise.all([one, two]), Array(2).fill({ allow: false, reason: "later" }));
  asks.settle("own 2", { allow: true });
  asks.settle("own 3", { allow: true });
  assert.deepEqual(await Promise.all([other, task]), Array(2).fill({ allow: true }));
  assert.deepEqual(told.slice(3), ["own 1 over", "own 2 over", "own 3 over"]);
});

test("a question goes once its last call is taken back, or with its task, and that is no answer", async () => {
  const [first, second] = [new AbortController(), new AbortController()];
  const calls = [first, second].map(({ signal }) => asks.ask("a", TAB, signal, "web 1"));
  first.abort();
  assert.equal(await calls[0], null);
  assert.deepEqual(told, ["own 1"], "another one waits for it");
  second.abort();
  assert.equal(await calls[1], null);
  assert.deepEqual(told, ["own 1", "own 1 over"]);
  assert.equal(await asks.ask("a", TAB, first.signal), null);
  const [mine, theirs] = [asks.ask("a", TAB, never), asks.ask("b", TAB, never)];
  asks.drop("a");
  assert.equal(await mine, null);
  asks.settle("own 3", { allow: true });
  assert.deepEqual(await theirs, { allow: true });
});
