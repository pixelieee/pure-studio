// What pages of the board are saved as, all the way to the files.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileName, fileNames } from "../src/shared/file-names.ts";
import { linked } from "../src/ui/board/saving/linked.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

const page = (id, text, x, html, more) => ({ id, kind: "page", x, y: 0, w: 390, h: 300, text, html, ...more });
const HOME = `<style>body{margin:0;background:linear-gradient(#fde,#def)}@media print{h1{display:none}}</style><h1>Home sheet</h1><a href="#more">more</a>`;
const MORE = `<h1></h1><script>document.querySelector("h1").textContent = "Made by a script"; const back = () => { location.hash = "#home"; };</script>`;

const pick = async (button, kind) => {
  await app.click(button);
  await app.click(".menu:popover-open .entry", kind);
};
const all = ".save-all";
const kept = (...name) => path.join(app.data, ...name);

test("a name is one that every system takes, and each file has its own", () => {
  assert.equal(fileName('a/b: "c"?  d. '), "a b c d");
  assert.equal(fileName("..."), "page");
  assert.equal(fileName("con"), "con_");
  assert.equal(fileName("nul.x"), "nul_.x");
  assert.equal(fileName(fileName("x".repeat(79) + " y")), "x".repeat(79));
  assert.deepEqual(fileNames(["Home", "home", "Home 2", "Home"]), ["Home", "home 2", "Home 2 2", "Home 3"]);
});

test("a page that leads to no other is saved as it is", () => {
  const files = { home: "Home.html", more: "</script>.html" };
  assert.equal(linked(page("home", "", 0, "<p>#other</p>"), files), "<p>#other</p>");
  const html = linked(page("home", "", 0, HOME), files);
  assert.ok(html.startsWith(HOME) && !html.includes("</script>.html"));
});

test("one page as a PDF: a sheet of its size, with its text", async () => {
  const shapes = [
    page("home", "Start: 1/2", 0, HOME),
    page("more", "More", 500, MORE),
    page(
      "wide",
      "More",
      1000,
      "<style>body{background:#123456}h1{margin:40px 0 0;height:20px;background:#fff}</style><h1></h1><p>wide</p>",
      { w: 800 },
    ),
  ];
  await start(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
  await app.see(".end");
  await pick(".page-name[data-of=wide] .spare", "PDF");
  await app.see(".copied", "已保存 More.pdf");
  const pdf = fs.readFileSync(kept("More.pdf"), "latin1");
  assert.match(pdf, /^%PDF-/);
  const sizes = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Math.round(m[1]), Math.round(m[2])]);
  assert.deepEqual(sizes, [[600, 225]]);
  assert.match(pdf, /\/ToUnicode/, "its text is text");
});

test("all pages: one PDF in the order of the board, or a folder of pictures", async () => {
  const title = fileName(await app.run("document.querySelector('.title .cut').textContent"));
  await pick(all, "PDF");
  await app.see(".copied", `已保存 ${title}.pdf`);
  const pdf = fs.readFileSync(kept(`${title}.pdf`), "latin1");
  const sizes = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => Math.round(m[1]));
  assert.deepEqual(sizes, [293, 293, 600]);
  await pick(all, "PNG 2×");
  await app.until("the folder to be there", () => fs.existsSync(kept(title, "More 2.png")));
  assert.deepEqual(fs.readdirSync(kept(title)).sort(), ["More 2.png", "More.png", "Start 1 2.png"]);
  const head = fs.readFileSync(kept(title, "More 2.png"));
  assert.deepEqual([head.readUInt32BE(16), head.readUInt32BE(20)], [1600, 600]);
  // The ground of the body is that of the whole page, and all is where it is in the window.
  const seen = await app.run(`(async () => {
    const image = new Image();
    image.src = "data:image/png;base64,${head.toString("base64")}";
    await image.decode();
    const on = Object.assign(document.createElement("canvas"), { width: 1600, height: 600 }).getContext("2d");
    on.drawImage(image, 0, 0);
    return [[0, 0], [100, 76], [100, 84], [10, 84], [100, 116], [100, 124], [1599, 599]].map(([x, y]) => on.getImageData(x, y, 1, 1).data[0]);
  })()`);
  assert.deepEqual(seen, [18, 18, 255, 18, 255, 18, 18]);
  // The folder that is there stays as it is.
  await pick(all, "HTML");
  await app.see(".copied", `已保存 ${title} 2`);
  assert.deepEqual(fs.readdirSync(kept(`${title} 2`)).sort(), ["More 2.html", "More.html", "Start 1 2.html"]);
});
