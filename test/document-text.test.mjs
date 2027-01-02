// A document that is edited and its text: what nobody touched stays letter for letter, and what was changed is written as it is read.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { endedAs, writeText } from "../src/main/project/write-file.ts";
import { enter, line, linkTo, list, look, make } from "../src/ui/pane/paper/edit/does.ts";
import { Keeper } from "../src/ui/pane/paper/edit/keeper.ts";
import { read } from "../src/ui/pane/paper/edit/read.ts";
import { write } from "../src/ui/pane/paper/edit/write.ts";

const TEXT = `Title
=====

A paragraph with *one* and __two__, a [link][1]
that goes on ~~here~~.\\
And \\*more\\* of \`it\`. https://example.com/a_b

* one
* two
   1) deep
   2) deeper

  a second part
* [x] three


| a | b |
|:--|--:|
| 1 | x \\| y |
|2|3|

~~~js
const a = "\`\`\`";
~~~

    indented

> said
> twice

![pic](a.png) and <b>this</b>

***
[1]: https://example.com "T"
Last line`;

/** Does something where `words` stand, and gives the text there is then. `whole`: the words are chosen. */
function after(text, words, does, { whole = false } = {}) {
  const { doc, written } = read(text);
  let from = -1;
  doc.descendants((n, pos) => {
    const i = n.isTextblock ? n.textBetween(0, n.content.size, "", "\0").indexOf(words) : -1;
    if (i >= 0 && from < 0) from = pos + 1 + i;
  });
  assert.ok(from >= 0, words);
  let state = EditorState.create({ doc });
  const to = from + words.length;
  const act = (command) =>
    command(state, (tr) => {
      state = state.apply(tr);
    });
  act((s, dispatch) => dispatch(s.tr.setSelection(TextSelection.create(s.doc, whole ? from : to, to))));
  does({ act, type: (t) => act((s, dispatch) => dispatch(s.tr.insertText(t))) });
  return write(state.doc, written);
}
const lines = (a, b) => b.split("\n").filter((l) => !a.split("\n").includes(l));

test("what nobody touched is as it was, however it is written", () => {
  for (const text of [TEXT, `${TEXT}\n`, `\n\n${TEXT}\n\n\n`, "", "a", "\n"]) {
    const { doc, written } = read(text);
    doc.check();
    assert.equal(write(doc, written), text === "\n" ? "" : text);
  }
});

test("a change is a change of its own line", () => {
  const change = (words) => {
    const out = after(TEXT, words, ({ type }) => type("!"));
    return [lines(TEXT, out), out.split("\n").length - TEXT.split("\n").length];
  };
  assert.deepEqual(change("one and")[0], ["A paragraph with *one* and! __two__, a [link][1]"]);
  assert.deepEqual(change("three"), [["* [x] three!"], 0]);
  assert.deepEqual(change("deeper"), [["   2) deeper!"], 0]);
  assert.deepEqual(change("x | y"), [["| 1 | x \\| y! |"], 0]);
  assert.deepEqual(change('const a = "```";'), [['const a = "```";!'], 0]);
  assert.deepEqual(change("twice"), [["> twice!"], 0]);
  assert.deepEqual(change("Last line"), [["Last line!"], 0]);
});

test("blocks stay apart, and as near as they were", () => {
  const text = "# One\ntext\n# Two\nmore\n";
  assert.equal(
    after(text, "One", ({ type }) => type("!")),
    "# One!\ntext\n# Two\nmore\n",
  );
  assert.equal(
    after(text, "Two", ({ act }) => act(make("p"))),
    "# One\ntext\n\nTwo\n\nmore\n",
  );
  const without = (i) => {
    const { doc, written } = read(text);
    const all = [0, 1, 2, 3].filter((n) => n !== i).map((n) => doc.child(n));
    return write(doc.type.create(null, all), written);
  };
  assert.equal(without(2), "# One\ntext\n\nmore\n");
  assert.equal(without(3), "# One\ntext\n# Two\n");
  assert.equal(
    after("a\n", "a", ({ act }) => act(enter)),
    "a\n",
  );
});

test("signs that are typed as words stay words", () => {
  for (const words of [
    "2 * 3 * 4",
    "# no heading",
    "a_b_c",
    "1. none",
    "<b>",
    "**",
    "[x](y)",
    "- a",
    "---",
    "===",
    "&amp;",
    "+ 1",
    "snake_case and *x*",
    "`",
  ]) {
    const out = after("start\n", "start", ({ act, type }) => {
      act((s, dispatch) => dispatch(s.tr.delete(1, 6)));
      type(words);
    });
    assert.equal(read(out).doc.textContent, words, out);
    assert.equal(read(out).doc.firstChild.type.name, "paragraph", out);
  }
  // Nothing is marked that means nothing.
  assert.equal(
    after("a\n", "a", ({ type }) => type(" 2 * 3, snake_case #1")),
    "a 2 * 3, snake_case #1\n",
  );
});

test("what one does to words and blocks is written the way one writes it", () => {
  const is = (text, words, out, does, whole = true) => assert.equal(after(text, words, does, { whole }), out);
  is("say it now\n", "it", "say **it** now\n", ({ act }) => act(look("strong")));
  is("say it now\n", "it ", "say *it* now\n", ({ act }) => act(look("em")));
  is("say **it** now\n", "it", "say it now\n", ({ act }) => act(look("strong")));
  is("say it now\n", "it", "say [it](https://a.b/c) now\n", ({ act }) => act(linkTo("https://a.b/c")));
  is("say [it](a.md) now\n", "it", "say it now\n", ({ act }) => act(linkTo("")), false);
  is("say [it](a.md) now\n", "i", "say [it](b c.md) now\n".replace("b c.md", "<b c.md>"), ({ act }) => act(linkTo("b c.md")), false);
  is("one\n\ntwo\n", "two", "one\n\n## two\n", ({ act }) => act(make("h2")));
  is("one\n\ntwo\n", "one", "> one\n\ntwo\n", ({ act }) => act(make("quote")));
  is("> one\n", "one", "one\n", ({ act }) => act(make("p")));
  is("one\n", "one", "```\none\n```\n", ({ act }) => act(make("code")));
  is("one\n", "one", "one\n\n|  |  |  |\n|---|---|---|\n|  |  |  |\n|  |  |  |\n", ({ act }) => act(make("table")));
  is("one\n\ntwo\n", "one", "one\n\n---\n\ntwo\n", ({ act }) => act(make("rule")));
  is("one\n", "one", "- one\n", ({ act }) => act(list("bullets")));
  is("* one\n* two\n", "one", "1. one\n2. two\n", ({ act }) => act(list("numbers")));
  is("1. one\n2. two\n", "one", "- one\n- two\n", ({ act }) => act(list("bullets")));
  is("- one\n- two\n", "one", "- [ ] one\n- [ ] two\n", ({ act }) => act(list("ticks")));
  is("- one\n", "one", "one\n", ({ act }) => act(list("bullets")));
});

test("a new line goes on with what it is in", () => {
  const go = (text, words) =>
    after(text, words, ({ act, type }) => {
      act(enter);
      type("new");
    });
  assert.equal(go("one\n\ntwo\n", "one"), "one\n\nnew\n\ntwo\n");
  assert.equal(go("- [x] one\n- [ ] two\n", "one"), "- [x] one\n- [ ] new\n- [ ] two\n");
  assert.equal(go("1. one\n2. two\n", "one"), "1. one\n2. new\n3. two\n");
  assert.equal(go("```js\na\n```\n", "a"), "```js\na\nnew\n```\n");
  assert.equal(
    after("one\n", "one", ({ act, type }) => {
      act(line);
      type("new");
    }),
    "one  \nnew\n",
  );
});

test("a file keeps the ends of its lines", () => {
  assert.equal(endedAs("a\r\nb\r\n", "a\nx\nb\n"), "a\r\nx\r\nb\r\n");
  assert.equal(endedAs("a\nb\r\nc", "a\nb\nd"), "a\nb\r\nd");
  assert.equal(endedAs("a\r\nb", "a\nb\nc"), "a\r\nb\r\nc");
  assert.equal(endedAs("a\nb\n", ""), "");
});

test("a text goes only over the one that it was made from", async (t) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "pure-write-"));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const file = path.join(project, "a.md");
  fs.writeFileSync(file, "\ufeffone\r\ntwo\r\n");
  assert.equal(await writeText(project, "a.md", "one\ntwo\n", "one\n2\n"), "saved");
  assert.equal(fs.readFileSync(file, "utf8"), "\ufeffone\r\n2\r\n");
  assert.equal(await writeText(project, "a.md", "one\ntwo\n", "mine"), "changed");
  assert.equal(fs.readFileSync(file, "utf8"), "\ufeffone\r\n2\r\n");
  assert.equal(await writeText(project, "b.md", "", "x"), "gone");
  assert.equal(fs.existsSync(path.join(project, "b.md")), false);
  await assert.rejects(writeText(project, "../a.md", "", "x"), /not in this project/);
  // Excel's Chinese: written anew it would be another file.
  fs.writeFileSync(file, Buffer.from([0xd6, 0xd0]));
  await assert.rejects(writeText(project, "a.md", "中", "x"), /encoding/);
});

test("what somebody else writes comes in, and is never written over unasked", async () => {
  let file = "a";
  let mine = "a";
  const said = [];
  const keeper = new Keeper(
    "a",
    {
      read: async () => file,
      write: async (was, text) => {
        if (was !== file) return "changed";
        file = text;
        return "saved";
      },
    },
    {
      text: () => mine,
      take: (text) => {
        mine = text;
      },
    },
    (trouble) => said.push(trouble),
  );
  mine = "ab";
  await keeper.keep();
  assert.equal(file, "ab");
  file = "theirs";
  await keeper.look();
  assert.equal(mine, "theirs");
  // Both at once.
  mine = "mine";
  file = "other";
  await keeper.keep();
  assert.deepEqual([file, mine, said], ["other", "mine", ["changed"]]);
  await keeper.keep();
  assert.equal(file, "other");
  await keeper.choose(false);
  assert.deepEqual([file, said.at(-1)], ["mine", null]);
  mine = "mine 2";
  file = "other 2";
  await keeper.look();
  await keeper.choose(true);
  assert.deepEqual([file, mine, said], ["other 2", "other 2", ["changed", null, "changed", null]]);
});
