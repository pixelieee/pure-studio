// So many at once, and what a git that fails says.
import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { gitIn } from "../src/main/project/git.ts";
import { turns } from "../src/main/system/concurrency.ts";

test("only so many run at once, in their order, and one that fails gives its place away", async () => {
  const inTurn = turns(2);
  const begun = [];
  const end = {};
  const run = (name) =>
    inTurn(() => {
      begun.push(name);
      return new Promise((done, fail) => {
        end[name] = { done: () => done(name), fail: () => fail(new Error(name)) };
      });
    });
  const [a, b, c, d] = ["a", "b", "c", "d"].map(run);
  assert.deepEqual(begun, ["a", "b"]);
  end.b.fail();
  await assert.rejects(b, /^Error: b$/);
  assert.deepEqual(begun, ["a", "b", "c"]);
  end.a.done();
  assert.equal(await a, "a");
  assert.deepEqual(begun, ["a", "b", "c", "d"]);
  end.c.done();
  end.d.done();
  assert.deepEqual(await Promise.all([c, d]), ["c", "d"]);
  // All places are free again.
  const [e, f] = ["e", "f"].map(run);
  assert.deepEqual(begun.slice(4), ["e", "f"]);
  end.e.done();
  end.f.done();
  await Promise.all([e, f]);
});

test("a git that fails says why in its own words, not which command it was", async () => {
  const failed = await gitIn(os.tmpdir())(["diff", "--no-such-option"]).catch((e) => e);
  assert.match(failed.message, /no-such-option/);
  assert.doesNotMatch(failed.message, /Command failed|core\.quotePath/);
  // Without a word it still names no path.
  assert.equal((await gitIn(os.tmpdir())(["rev-parse", "--verify", "-q", "nope"]).catch((e) => e)).message.includes("quotePath"), false);
});
