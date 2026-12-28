import assert from "node:assert/strict";
import { test } from "node:test";
import { rows } from "../src/ui/review/diff.ts";
import { inOrder, messageOf, notesIn, place, wordsOf } from "../src/ui/review/notes.ts";

const note = (id, kind, line, text, words, more) => ({ id, path: "src/a b.ts", kind, line, text, words, open: false, ...more });

test("a comment stays with its line when the lines above it change, and is loose when its line is gone", () => {
  const all = rows("@@ -1,3 +1,4 @@\n }\n+new\n }\n-old\n+x\n");
  const at = (n) => [...place([n], all).at.keys()];
  assert.deepEqual(at(note(1, "add", 3, "new", "?")), [1], "the same words nearby");
  assert.deepEqual(at(note(1, "same", 3, "}", "?")), [2], "of two that read the same, the nearer one");
  assert.deepEqual(at(note(1, "add", 3, "}", "?")), [2], "new since the last commit, but not to the task");
  assert.deepEqual(at(note(1, "del", 3, "x", "?")), [], "an added line is not the removed one");
  assert.equal(place([note(1, "add", 1, "gone", "?")], all).loose.length, 1);
});

test("comments go out as one message, in the order of the changes, and are found in it again", () => {
  const files = [{ path: "src/a b.ts", diff: "@@ -1,2 +8,3 @@\n one\n-two\n+\n+  # 二\n", added: 2, removed: 1 }];
  const notes = [
    note(1, "add", 1, "x", "its file is gone", { path: "z.ts" }),
    note(2, "add", 3, "  # 二", "why?\n\n> not a line"),
    note(3, "del", 2, "two", "keep this"),
    note(4, "add", 9, "", "an empty line"),
    note(5, "same", 8, "one", "half writ", { open: true }),
  ];
  const message = messageOf(inOrder(notes, files));
  assert.equal(
    message,
    "> src/a b.ts:2\n> - two\n\nkeep this\n\n> src/a b.ts:9\n> + \n\nan empty line\n\n> src/a b.ts:10\n> +   # 二\n\nwhy?\n\n> not a line\n\n> z.ts:1\n> + x\n\nits file is gone",
  );
  assert.deepEqual(
    notesIn(message).map((n) => [n.path, n.line, n.kind, n.text, n.words]),
    [
      ["src/a b.ts", 2, "del", "two", "keep this"],
      ["src/a b.ts", 9, "add", "", "an empty line"],
      ["src/a b.ts", 10, "add", "  # 二", "why?\n\n> not a line"],
      ["z.ts", 1, "add", "x", "its file is gone"],
    ],
  );
  assert.equal(wordsOf("> src/a.ts:2\n> - two\n\nkeep"), "keep");
});

test("a message with an ordinary quote is not taken for comments", () => {
  for (const said of ["> one\n\nwhy?", "plain", "why?\n\n> a.ts:1\n> + x\n\nthis"]) assert.equal(notesIn(said), null);
  assert.equal(wordsOf("> one\n\nwhy?"), "why?");
});
