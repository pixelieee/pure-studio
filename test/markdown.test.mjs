import assert from "node:assert/strict";
import { test } from "node:test";
import { changeOf, rows } from "../src/ui/review/diff.ts";
import { blocks, inline } from "../src/ui/talk/prose/markdown.ts";

const plain = (parts) => parts.map((p) => p.text ?? plain(p.parts)).join("");

test("an address ends where Chinese punctuation begins", () => {
  for (const [text, url] of [
    ["（本地原型 http://127.0.0.1:4173/）里，能直接操作", "http://127.0.0.1:4173/"],
    ["看“https://a.dev/x?y=1”：很快", "https://a.dev/x?y=1"],
    ["https://a.dev/维基！", "https://a.dev/维基"],
  ])
    assert.equal(inline(text).find((p) => p.kind === "link").href, url);
});

test("blocks: headings, lists in lists, code, quotes, tables", () => {
  const b = blocks(
    "# A\n\ntext\nmore\n\n- one\n  - two\n- three\n\n1. x\n2. y\n\n```ts\nconst a = 1;\n\n- no\n```\n> q\n\n| a | b |\n|---|---|\n| 1 | `x` |\n",
  );
  assert.deepEqual(
    b.map((x) => x.kind),
    ["h", "p", "list", "list", "code", "quote", "table"],
  );
  assert.deepEqual([b[2].items.length, b[2].items[0][1].kind, b[3].ordered], [2, "list", true]);
  assert.equal(b[4].text, "const a = 1;\n\n- no");
  assert.equal(b[6].rows[0][1][0].kind, "code");
});

test("a table may stand right below a text", () => {
  const b = blocks("**Tabs**\n| tab | page |\n|---|---|\n| 4 | a |\n| 6 | b |\n\nmore");
  assert.deepEqual(
    b.map((x) => x.kind),
    ["p", "table", "p"],
  );
  assert.equal(b[0].parts[0].kind, "strong");
  assert.equal(b[1].rows.length, 2);
  assert.deepEqual(
    blocks("one\na | b\n---\nc").map((x) => x.kind),
    ["p"],
    "a line of dashes makes no table of a text with a stroke in it",
  );
});

test("an unclosed fence is code to the end, as while streaming", () => {
  const b = blocks("a\n```js\nlet x");
  assert.deepEqual([b[1].kind, b[1].text], ["code", "let x"]);
});

test("inline: strong, code, links; stars in code and in names stay", () => {
  assert.deepEqual(
    inline("**b `c`** and *e*").map((p) => p.kind),
    ["strong", "text", "em"],
  );
  assert.deepEqual(inline("`a**b**`"), [{ kind: "code", text: "a**b**" }]);
  assert.equal(plain(inline("2 * 3 * 4 and packages/*/src")), "2 * 3 * 4 and packages/*/src");
  assert.deepEqual(inline("见 https://a.dev/x。好"), [
    { kind: "text", text: "见 " },
    { kind: "link", text: "https://a.dev/x", href: "https://a.dev/x" },
    { kind: "text", text: "。好" },
  ]);
});

test("only web links become links, and markup stays text", () => {
  assert.equal(
    inline("[x](javascript:alert(1))").some((p) => p.kind === "link"),
    false,
  );
  assert.equal(plain(inline("<img src=x onerror=alert(1)>")), "<img src=x onerror=alert(1)>");
});

test("a long line of stars or backticks does not hang the parser", () => {
  const start = process.hrtime.bigint();
  inline("*a ".repeat(4000));
  inline("`".repeat(4000));
  blocks("- ".repeat(2000));
  assert.ok(Number(process.hrtime.bigint() - start) / 1e6 < 2000);
});

test("diff rows carry their line numbers and the lines left out", () => {
  const r = rows("@@ -10,3 +10,3 @@ fn\n a\n-b\n+c\n d\n@@ -30 +30 @@\n-x\n+y\n\\ No newline at end of file\n");
  assert.deepEqual(r[0], { kind: "gap", hidden: 9 });
  assert.deepEqual(
    r.slice(1, 5).map((x) => `${x.kind}${x.line}${x.text}`),
    ["same10a", "del11b", "add11c", "same12d"],
  );
  assert.deepEqual(r[5], { kind: "gap", hidden: 17 });
});

test("an edit that waits shows only what it changes", () => {
  const told = (tool, input) => changeOf(tool, input).map((r) => `${{ same: " ", add: "+", del: "-" }[r.kind]}${r.text}`);
  assert.deepEqual(told("edit", { edits: [{ old_text: "a\nb\nc\n", new_text: "a\nx\ny\nc\n" }] }), [" a", "-b", "+x", "+y", " c"]);
  assert.deepEqual(
    told("edit", {
      edits: [
        { old_text: "a\na", new_text: "a" },
        { old_text: "b", new_text: "" },
      ],
    }),
    [" a", "-a", "-b"],
  );
  assert.deepEqual(told("write", { content: "a\r\n\r\nb\r\n" }), ["+a", "+", "+b"]);
  for (const input of [{}, { edits: "x" }, { edits: [null, 3, { old_text: 1 }] }]) assert.deepEqual(told("edit", input), []);
  assert.deepEqual(told("shell", { command: "ls" }), []);
});
