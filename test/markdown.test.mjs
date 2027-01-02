import assert from "node:assert/strict";
import { test } from "node:test";
import { changeOf, rows } from "../src/ui/review/diff.ts";
import { blocks } from "../src/ui/talk/prose/markdown.ts";

/** The parts of a text that is one paragraph. */
const inline = (text) => {
  const all = blocks(text);
  assert.deepEqual(
    all.map((b) => b.kind),
    ["p"],
    text,
  );
  return all[0].parts;
};
const plain = (parts) => parts.map((p) => p.text ?? plain(p.parts ?? [])).join("");
/** Parts in short: **strong**, _em_, ~del~, `code`, <link>, and ⏎ for the end of a line. */
const brief = (parts) =>
  parts
    .map((p) => {
      const within = p.parts ? brief(p.parts) : p.text;
      return {
        text: within,
        strong: `**${within}**`,
        em: `_${within}_`,
        del: `~${within}~`,
        code: `\`${within}\``,
        link: `<${within}>`,
        br: "⏎",
      }[p.kind];
    })
    .join("");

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
  assert.deepEqual([b[2].items.length, b[2].items[0].blocks[1].kind, b[3].ordered], [2, "list", true]);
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
  assert.equal(
    blocks("one\na | b\n---\nc").some((x) => x.kind === "table"),
    false,
    "a line of dashes makes no table of a text with a stroke in it",
  );
});

test("an unclosed fence is code to the end, as while streaming", () => {
  const b = blocks("a\n```js\nlet x");
  assert.deepEqual([b[1].kind, b[1].text], ["code", "let x"]);
});

test("what is there already keeps its kind while the next words are written", () => {
  const text = "Words\n\n**Strong** first\n\n- one\n- two\n\nlast words\n- three";
  let was = [];
  for (let i = 1; i <= text.length; i++) {
    const now = blocks(text.slice(0, i)).map((b) => b.kind);
    assert.deepEqual(now.slice(0, was.length), was, JSON.stringify(text.slice(0, i)));
    was = now;
  }
  assert.deepEqual(was, ["p", "p", "list", "p", "list"]);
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

test("strong words of Chinese text need no space around them", () => {
  for (const text of [
    "**注意：**后面",
    "这是**“引号”**里",
    "把**`code`**放",
    "前**中（括号）**后 **重点** 和 **另外**。",
    "**“甲”**和**“乙”**",
  ])
    assert.equal(brief(inline(text)), text);
});

test("what only looks like a mark stays: powers, patterns, names, and a single line for about", () => {
  for (const text of ["2*3*4 和 *.ts,*.js 和 src/*/x/*/y", "__init__.py 和 snake_case_name", "约 ~10~20 个，~30 个", "x[^1]"])
    assert.deepEqual(inline(text), [{ kind: "text", text }]);
});

test("a link to a file is known as one, with how it was written; another scheme stays text", () => {
  const near = (raw, text, href, picture = false) => assert.deepEqual(inline(raw), [{ kind: "near", picture, text, href, raw }]);
  near("[说明](./docs/a.md)", "说明", "./docs/a.md");
  near("[这里](#a)", "这里", "#a");
  near("[a](C:/p/a.ts)", "a", "C:/p/a.ts");
  near("![图](a.png)", "图", "a.png", true);
  for (const text of ["[x](file:///C:/a)", "[x](data:text/html,a)", "[x](//a.dev/b)", "[x](vbscript:a)"])
    assert.deepEqual(inline(text), [{ kind: "text", text }]);
});

test("the rest of what models write: lines through words, both at once, escapes, ends of lines, links by name", () => {
  for (const [text, is] of [
    ["~~old~~ new", "~old~ new"],
    ["***both***", "_**both**_"],
    ["\\*not\\*", "*not*"],
    ["one<br>two", "one⏎two"],
    ["<https://a.dev>", "<https://a.dev>"],
    ["__strong words__ and _it_", "**strong words** and _it_"],
    ["![a picture](https://a.dev/b.png)", "<a picture>"],
  ])
    assert.equal(brief(inline(text)), is);
  assert.deepEqual(blocks("see [a][1]\n\n[1]: https://a.dev")[0].parts[1], { kind: "link", text: "a", href: "https://a.dev" });
  assert.deepEqual(
    blocks("note[^1]\n\n[^1]: what it says").map((b) => plain(b.parts)),
    ["note[^1]", "[^1]: what it says"],
    "a note at the foot is not taken away",
  );
  assert.deepEqual([blocks("Title\n=====")[0].level, blocks("words\n-")[0].kind], [1, "p"]);
});

test("items that can be ticked say whether they are", () => {
  const [list] = blocks("- [x] done\n- [ ] open\n- plain");
  assert.deepEqual(
    list.items.map((i) => [i.done, plain(i.blocks[0].parts)]),
    [
      [true, "done"],
      [false, "open"],
      [undefined, "plain"],
    ],
  );
});

test("a stroke in code does not cut a cell of a table, and nothing of the row is lost", () => {
  const [table, after] = blocks("| a | b |\n|:--|--:|\n| smooth | `ln|z|` here |\n| x\\|y | 2 |\n\nafter");
  assert.deepEqual(
    table.rows.map((r) => r.map(brief)),
    [
      ["smooth", "`ln|z|` here"],
      ["x|y", "2"],
    ],
  );
  assert.deepEqual([table.sides, plain(after.parts)], [["left", "right"], "after"]);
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
  for (const text of ["*a ", "**a*b", "`", "- ", "[a](", "~~a", "<a "]) blocks(text.repeat(4000));
  // Nested deeper than can be read: it is there as it was written.
  const deep = ">".repeat(20_000);
  assert.ok(JSON.stringify(blocks(deep)).includes(">>>") || blocks(deep)[0].kind === "quote");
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
