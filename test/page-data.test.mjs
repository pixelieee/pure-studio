// The files that a page of the board names: what is read of them, and how it gets into the page.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { readData } from "../src/main/board/read-data.ts";
import { filesOf, filled } from "../src/shared/page-data.ts";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "data-"));
after(() => fs.rmSync(dir, { recursive: true, maxRetries: 5 }));
const write = (name, what) => fs.writeFileSync(path.join(dir, name), what);
const read = async (name) => (await readData(dir, [name]))[0];
const rows = async (name) => JSON.parse((await read(name)).json);

test("a table: numbers where a whole column is some, names as they were written", async () => {
  write("a.csv", '\uFEFFid, sum ,note\r\n007,5,"a, ""b"""\r\n008,-1.5,\r\n\r\n');
  assert.deepEqual(await rows("a.csv"), [
    { id: "007", sum: 5, note: 'a, "b"' },
    { id: "008", sum: -1.5, note: null },
  ]);
  // One value that is none, and the column stays words: a sum over half of it would be wrong without a word.
  write("b.csv", "sum;long\n1;12345678901234567890\n1,5;2\n");
  assert.deepEqual(await rows("b.csv"), [
    { sum: "1", long: "12345678901234567890" },
    { sum: "1,5", long: "2" },
  ]);
  write("c.tsv", "a\tb\n1,2\t3\n");
  assert.deepEqual(await rows("c.tsv"), [{ a: "1,2", b: 3 }]);
  write("d.csv", "a,b\n1\n1,2,3\n1,2\n");
  assert.equal((await read("d.csv")).uneven, 2);
  // As Excel writes it in Chinese: "地区" and "华东" in GB 18030.
  write("e.csv", Buffer.from("b5d8c7f80abbaab6ab0a", "hex"));
  assert.deepEqual(await rows("e.csv"), [{ 地区: "华东" }]);
});

test("JSON as it is; and why there is nothing of a file", async () => {
  write("a.json", '[{"a":1},{"b":2}]');
  const { rows: many, columns } = await read("a.json");
  assert.deepEqual([many, columns], [2, ["a", "b"]]);
  write("b.json", '{"a":[1]}');
  assert.equal((await read("b.json")).rows, null);
  write("c.json", "{");
  write("d.txt", "x");
  write("large.csv", Buffer.alloc(5 * 1024 * 1024 + 1, "a"));
  const why = (await readData(dir, ["c.json", "d.txt", "large.csv", "no.csv", "../x.csv"])).map((s) => s.trouble);
  assert.deepEqual(why, ["broken", "kind", "large", "gone", "gone"]);
});

test("the page is filled with its data, which ends nothing in it", () => {
  const html = `<p data-file="no.csv"></p><script id=s type="application/json" data-file="a.csv">old</script><script>1</script><script data-file='b "c".json'></script>`;
  assert.deepEqual(filesOf(html), ["a.csv", 'b "c".json']);
  const page = filled(html, [{ file: "a.csv", json: '["</script>$&"]' }]);
  assert.ok(page.includes(`data-file="a.csv">["\\u003c/script>$&"]</script><script>1</script>`), page);
  assert.ok(page.endsWith(`.json'>[]</script>`));
});

test("a page reckons from its file, on the board and as it runs, and again when the file is another one", async () => {
  write("sales.csv", "地区,金额\n华东,5\n华南,7\n");
  const app = await openApp({ agent, settings: { projects: [dir], lang: "zh" } });
  try {
    const script = `const all = JSON.parse(document.getElementById("s").textContent); document.querySelector("h1").textContent = "共 " + all.reduce((n, r) => n + r.金额, 0);`;
    const html = `<h1></h1><script type="application/json" id="s" data-file="sales.csv"></script><script>${script}</script>`;
    await app.type(
      `browse! ${JSON.stringify([["board_edit", { shapes: [{ id: "dash", kind: "page", text: "看板", w: 900, h: 500, html }] }]])}`,
    );
    await app.key("Enter");
    const rest = `[...document.querySelectorAll(".a-page iframe")].at(-1).contentDocument?.querySelector("h1")?.textContent`;
    await app.is(rest, "共 12");
    await app.see(".end");
    assert.equal(await app.run(`document.querySelector(".talk, main").textContent.includes("失败")`), false);

    await app.click(".page-name .data-of");
    await app.see(".sources", "2 行 · 2 列");
    assert.equal(await app.run(`[...document.querySelectorAll(".first-rows td")].map((e) => e.textContent).join()`), "华东,5,华南,7");
    assert.ok((await app.run(`document.querySelector(".sources details pre").textContent`)).includes("all.reduce"));
    write("sales.csv", "地区,金额\n华东,50\n");
    await app.click(".sources > .pick", "重新读取");
    await app.is(rest, "共 50");

    fs.rmSync(path.join(dir, "sales.csv"));
    await app.click(".sources > .pick", "重新读取");
    await app.see(".sources .amiss", "未在项目中找到此文件");
    await app.see(".page-name .data-of.amiss", "数据读取失败");
    await app.is(rest, "共 0");
  } finally {
    await app.close();
  }
});
