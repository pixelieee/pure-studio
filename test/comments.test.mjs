// Comments on the board as data: what a deed makes of them, what is taken from a file, where they are kept, and what the agent hears.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Comments } from "../src/main/board/comment-store.ts";
import { withComments } from "../src/main/board/comment-tools.ts";
import { after, commentsFrom, commentsTold, deedsFrom, unsentIn } from "../src/shared/comments.ts";

const said = (text, more = {}) => ({ by: "user", text, time: 1, ...more });
const one = (id, ...all) => ({ id, at: { shape: "home", x: 10, y: 20 }, named: "Home · Title", said: all });

test("what the user says last can be reworded until it is sent, and who says more opens it again", () => {
  let all = [one("c1", said("larger"))];
  const does = (...deeds) => (all = deeds.reduce(after, all));
  does({ does: "reword", id: "c1", text: "much larger" });
  assert.equal(all[0].said[0].text, "much larger");
  does({ does: "sent", ids: ["c1"] }, { does: "reword", id: "c1", text: "smaller" });
  assert.deepEqual([all[0].said[0].text, unsentIn(all[0]).length], ["much larger", 0]);
  does({ does: "done", id: "c1", done: true }, { does: "say", id: "c1", said: { by: "agent", text: "20px now", time: 2 } });
  assert.deepEqual([all[0].done, all[0].news], [true, true], "the answer of the agent leaves it done, and is news");
  does({ does: "read", id: "c1" }, { does: "say", id: "c1", said: said("still small") });
  assert.deepEqual([all[0].done, all[0].news, unsentIn(all[0]).length], [undefined, undefined, 1]);
  assert.equal(after(all, { does: "add", comment: one("c1", said("other")) }), all, "one that is there stays as it is");
});

test("what is no comment is left out of a file, and what is no deed is not done", () => {
  const good = { ...one("c1", said("a")), at: { shape: "home", x: 1, y: 2, path: [1, 0], as: "b", words: "Hi", dx: 3, dy: 4 } };
  assert.deepEqual(commentsFrom([good, { id: "c2" }, one("no id!", said("a")), one("c3"), one("c4", { by: "else", text: "a", time: 1 })]), [
    good,
  ]);
  assert.deepEqual(commentsFrom("nothing"), []);
  assert.deepEqual(
    deedsFrom([
      { does: "fly", id: "c1" },
      { does: "read", id: "c1" },
      { does: "say", id: "c1", said: {} },
    ]),
    [{ does: "read", id: "c1" }],
  );
});

test("the agent reads what was sent to it and is open, answers there, and says what is done", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "comments-"));
  try {
    const whose = { task: "t", session: null };
    const store = new Comments(dir);
    const add = (...all) => store.change(whose, () => all.map((comment) => ({ does: "add", comment })));
    await add(one("c1", said("larger", { sent: true })), one("c2", said("for me alone")));
    const told = [];
    const board = async (name) => [{ type: "text", text: `${name} of the board` }];
    const run = withComments(
      board,
      store,
      async () => whose,
      (deeds) => told.push(...deeds),
    );
    const text = async (...call) => (await run(...call, AbortSignal.timeout(5000))).map((c) => c.text).join("\n");
    const read = await text("board_read", {});
    assert.match(read, /^board_read of the board\n.*open:\nc1 on home, "Home · Title": user: "larger"$/s);
    assert.doesNotMatch(read, /for me alone/);
    assert.equal(await text("board_read", { page: "home" }), "board_read of the board", "the HTML of a page is that alone");
    await assert.rejects(text("board_comment", { comment: "c9", text: "done" }), /no comment "c9"/);
    await assert.rejects(text("board_comment", { comment: "c1", text: " " }), /"text"/);
    await text("board_comment", { comment: "c1", text: "20px now", done: true });
    assert.deepEqual(
      told.map((d) => d.does),
      ["say", "done"],
    );
    assert.equal(await text("board_read", {}), "board_read of the board", "nothing is open");
    // The conversation has a name now: they are in its file, also for the next run of the app.
    whose.session = "s-1";
    assert.equal((await store.read(whose))[0].done, true);
    assert.deepEqual(
      (await new Comments(dir).read(whose)).map((c) => c.id),
      ["c1", "c2"],
    );
    await store.change(whose, () => ["c1", "c2"].map((id) => ({ does: "remove", id })));
    assert.deepEqual(fs.readdirSync(dir), []);
    await assert.rejects(store.read({ task: "t", session: "../other" }), /name of a conversation/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("only what the agent has is told to it", () => {
  const all = [one("c1", said("a", { sent: true }), { by: "agent", text: "b", time: 2 }, said("c"))];
  assert.match(commentsTold(all), /user: "a"; you: "b"$/);
  assert.equal(commentsTold([{ ...all[0], done: true }]), "");
  assert.match(commentsTold([{ ...all[0], at: { x: 1.4, y: 2 } }]), /c1 at 1, 2,/);
});
