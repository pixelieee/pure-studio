// How code is read for its colours, and whether they can be read.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Block, KINDS, Lexer, languageOf, rowsOf } from "../src/ui/code/lexer.ts";
import { PALETTES } from "../src/ui/parts/code-colours.ts";
import { rows } from "../src/ui/review/diff.ts";

/** The pieces that have a colour, as "kind text". */
const read = (name, text) => {
  const lexer = new Lexer(text, languageOf(name));
  lexer.read();
  const out = [];
  for (let i = 0; i < lexer.found.length; i += 3)
    out.push(`${KINDS[lexer.found[i + 2]]} ${text.slice(lexer.found[i], lexer.found[i + 1])}`);
  return out;
};

test("every language: words, strings, values, names and notes", () => {
  const cases = {
    "a.ts": ["const a = b(1); // no", ["word const", "name b", "number 1", "note // no"]],
    js: ["return /[/'\"]/g.test(x) / 2", ["word return", "string /[/'\"]/g", "name test", "number 2"]],
    tsx: [`<Foo a={\`x\${{ b: 1 }.b}\`}>don't</Foo>`, ["word <Foo", "string `", "string x", "number 1", "string `", "word </Foo"]],
    json: ['{"a": [1, "b", true]}', ['name "a"', "number 1", 'string "b"', "number true"]],
    py: [
      'def f():\n  """a\n  b"""\n  return None # c',
      ["word def", "name f", 'string """a\n  b"""', "word return", "number None", "note # c"],
    ],
    sh: [
      "if [ $# -gt 0 ]; then echo 'a' --for -5 a#b; fi # c",
      ["word if", "name $#", "number -gt", "word then", "string 'a'", "number --for", "number -5", "word fi", "note # c"],
    ],
    ps1: [
      'If ($a -eq $null) { Write-Host "x`"y" } <# b #>',
      ["word If", "name $a", "number -eq", "number $null", "name Write-Host", 'string "', 'string x`"y', 'string "', "note <# b #>"],
    ],
    css: ["a:hover { color: #fff; margin: 1px !important }", ["name color", "number #fff", "name margin", "number 1px", "word !important"]],
    html: [
      "<a b='c'>if</a><script>if</script>",
      ["word <a", "name b", "string 'c'", "word >", "word </a", "word >", "word <script", "word >", "word if", "word </script", "word >"],
    ],
    md: ["# A\n- `b` [c](d)", ["word # A", "number -", "string `b`", "name [c](d)"]],
    go: ["func f() { x := `a\nb`; return nil }", ["word func", "name f", "string `a\nb`", "word return", "number nil"]],
    rust: ["fn f<'a>(x: &'a str) { print!(r#\"\"\"#, 'b') }", ["word fn", "name print!", 'string r#"""#', "string 'b'"]],
    java: ["@Override public int f() { return 0; }", ["name @Override", "word public", "word int", "name f", "word return", "number 0"]],
    "c++": ["#include <a>\nint a = '\\''; /* b", ["word #include", "string <a>", "word int", "string '\\''", "note /* b"]],
    "c#": ['var a = @"\\"; get();', ["word var", 'string @"\\"', "word get"]],
    sql: ["Select count(*) from a where b = 'c' -- d", ["word Select", "name count", "word from", "word where", "string 'c'", "note -- d"]],
    yml: ["- on: true # a\n  b: it's 5\n  c: a#b", ["name on", "number true", "note # a", "name b", "name c"]],
    toml: ["[a]\nb.c = 'd' # e", ["word [a]", "name b.c", "string 'd'", "note # e"]],
  };
  for (const [name, [text, expected]] of Object.entries(cases)) assert.deepEqual(read(name, text), expected, name);
  assert.equal(languageOf("text"), undefined);
  assert.equal(languageOf(""), undefined);
});

test("what stands in a text in quotes is read as what it is, also with quotes of its own", () => {
  const cases = [
    ["sh", 'cd "$(dirname "$0")/.." && a', ['string "', 'string "', "name $0", 'string "', "string /..", 'string "']],
    ["sh", 'a "$(b (c) d)e ${f:-"g"} $" h', ['string "', "string e ", 'name ${f:-"g"}', "string $", 'string "']],
    ["sh", 'read a <<< "b"\necho if', ['string "', "string b", 'string "', "word if"]],
    [
      "ps1",
      "\"$a: $($b.c -join ', ')d\" + $e",
      ['string "', "name $a", "string : ", "name $b", "number -join", "string ', '", "string d", 'string "', "name $e"],
    ],
    [
      "py",
      'f"a {b[1]} {{c}} d" + rf\'{"e"}\'',
      ['string f"', "string a ", "number 1", "string {{c}} d", 'string "', "string rf'", 'string "e"', "string '"],
    ],
    ["py", 'x = f"a\nreturn 1', ["word return", "number 1"]],
    ["py", 'f"""a\n{1}\nb"""', ['string f"""', "string a\n", "number 1", "string b", 'string """']],
  ];
  for (const [name, text, expected] of cases) assert.deepEqual(read(name, text), expected, text);
});

test("a member is no word of the language, and a word that may be a name needs its place", () => {
  assert.deepEqual(read("ts", "a.delete; a.default; type = from; type A = 1; [...new B]"), ["word type", "number 1", "word new"]);
});

const long = Array.from({ length: 40 }, (_, i) => `/* ${i}\n*/ const a${i} = \`x\${b(${i})}\n\` // c\n`).join("");

test("code that is being written ends up as code that came at once, and its settled lines stay", () => {
  const block = new Block("", "ts");
  let before = block.lines;
  for (let n = 1; n <= long.length; n += 3) {
    assert.ok(block.grow(long.slice(0, n)));
    assert.equal(block.lines.map((l) => l.map((p) => p.text).join("")).join("\n"), long.slice(0, n));
    if (n > 300) assert.equal(block.lines[3], before[3]);
    before = block.lines;
  }
  block.grow(long);
  assert.deepEqual(block.lines, new Block(long, "ts").lines);
  assert.equal(block.grow("other"), false);
});

test("a change: a comment over several lines is one on both sides, and the sides do not mix", () => {
  const all = rows("@@ -1,4 +1,4 @@\n a();\n-/* old\n+// new\n b();\n@@ -20 +20 @@\n+if\n");
  const lines = rowsOf(all, "a.ts").map((l) => l.map((p) => `${p.kind ?? ""} ${p.text}`));
  assert.deepEqual(lines, [["name a", " ();"], ["note /* old"], ["note // new"], ["name b", " ();"], [], ["word if"]]);
  assert.equal(rowsOf(all, "a.bin"), null);
});

test("no text takes long, whatever stands in it", () => {
  const names = ["ts", "json", "py", "sh", "ps1", "css", "scss", "html", "md", "go", "rs", "java", "c", "cs", "sql", "yml", "toml"];
  const parts = [
    "'",
    '"',
    "`",
    "\\'",
    "/",
    "/[",
    "<a",
    "[",
    "a:",
    "a",
    "${",
    "{",
    "<<a",
    "#",
    "- ",
    "a: b ",
    "=/",
    " ",
    "\n",
    "<!--",
    "@",
    "$",
    "a.",
    "x!",
  ];
  for (const name of names)
    for (const part of parts) {
      const text = part.repeat(30_000 / part.length);
      const lexer = new Lexer(text, languageOf(name));
      // Work that grows with the square of the length would take many times that.
      assert.ok(lexer.read(text.length, 1000), `${name}: ${part}`);
    }
});

test("the colours of every palette can be read, day and night, also on lines that were added or removed", () => {
  const css = fs.readFileSync(path.join(import.meta.dirname, "../src/ui/css/colours.css"), "utf8");
  const [day, night] = css.split("@media (prefers-color-scheme: dark)");
  // What a sample shows for the other time of day is what is there at that time.
  for (const [of, sheet] of [
    ["by-day", day],
    ["by-night", night],
  ])
    for (const [, name, value] of new RegExp(`\\.${of} \\{([^}]+)\\}`).exec(day)[1].matchAll(/--([\w-]+): ([^;]+);/g))
      assert.equal(new RegExp(`--${name}: ([^;]+);`).exec(sheet)[1], value, `${name} ${of}`);
  const own = / {2}:root \{([^}]+)\}/.exec(night)[1];
  for (const [, name, value] of /\[data-code="pure-night"\] \{([^}]+)\}/.exec(day)[1].matchAll(/--([\w-]+): ([^;]+);/g))
    assert.equal(new RegExp(`--${name}: ([^;]+);`).exec(own)?.[1], value, `${name}, before a palette is known`);
  const colour = (sheet, name, within = sheet) => {
    const value = new RegExp(`--${name}: ([^;]+);`).exec(within)[1];
    if (value.startsWith("var(--")) return colour(sheet, value.slice(6, -1));
    if (!value.startsWith("#")) return value.match(/[\d.]+/g).map(Number);
    const hex = value.length === 4 ? value.replace(/\w/g, "$&$&") : value;
    return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  };
  const over = ([r, g, b, a], under) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  const light = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const sheet of [day, night]) {
    const page = colour(sheet, "bg");
    const grounds = [page, colour(sheet, "up")].flatMap((g) => [g, over(colour(sheet, "add"), g), over(colour(sheet, "del"), g)]);
    for (const palette of PALETTES) {
      const name = sheet === day ? palette : `${palette}-night`;
      const own = new RegExp(`\\[data-code="${name}"\\] \\{([^}]+)\\}`).exec(day)[1];
      for (const kind of KINDS)
        for (const ground of grounds) {
          const [a, b] = [light(colour(sheet, `code-${kind}`, own)), light(ground)].sort((x, y) => y - x);
          const contrast = (a + 0.05) / (b + 0.05);
          assert.ok(contrast >= 4.5, `${palette}, ${sheet === day ? "day" : "night"}, ${kind} on ${ground}: ${contrast.toFixed(2)}`);
        }
    }
  }
});
