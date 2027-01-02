// Pages of the board as a PowerPoint file: their text is text there, over a picture of the rest.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import JSZip from "jszip";
import { app, openShared, start } from "./shared.mjs";

openShared();

const ONE = `<!doctype html><style>
  body { margin: 0; padding: 60px 140px; box-sizing: border-box; height: 1080px; background: #f4efe6; color: #1c1b19; font: 400 40px/1.2 "No Such Face", Georgia, serif }
  h1 { font-size: 96px; margin: 0 0 40px; letter-spacing: 1px } .row { display: flex; gap: 40px } .card { flex: 1; padding: 32px; background: #fff; border-radius: 20px }
  .card b { display: block; font-size: 72px; color: #b4532a } .shine { background: linear-gradient(90deg, red, blue); -webkit-background-clip: text; color: transparent }
  .turned { position: absolute; right: 40px; top: 40px; rotate: 20deg } .up { text-transform: uppercase; text-align: right }
</style>
<h1>手冲咖啡</h1>
<p style="width: 1200px">水温保持在 <strong>92 度</strong>，分三次注水。<br>第一次只用 <em style="color: rgba(0, 0, 255, 0.5)">40 克</em>，等三十秒让咖啡粉充分膨胀，再慢慢画圈，直到两百克为止。</p>
<div class="row"><div class="card"><b>15 g</b>咖啡粉</div><div class="card"><b>1:15</b>粉水比</div></div>
<p class="shine">Shines</p><p class="turned">Turned</p><p class="up">good morning</p>
<p class="gaps" style="margin: 0"><b>45</b><small style="margin-left: 12px">grams</small></p>
<div style="overflow: hidden; height: 50px; width: 400px"><p style="margin: 0">Seen</p><p style="margin: 0">Cut off</p></div>
<style>.quote::before { content: "“" }</style><p class="quote" style="width: 300px; margin: 0">Quoted words that take two lines</p>
<svg width="200" height="60"><text y="40">In a drawing</text></svg>`;
const TWO = `<!doctype html><body style="margin: 0; background: #123; color: #fff"><h1 id="t"></h1><script>document.getElementById("t").textContent = "Made by a script"</script>`;

test("each page is a slide with its text, and with what the speaker says", async () => {
  const shapes = [
    { id: "one", text: "One", kind: "page", w: 1920, h: 1080, html: ONE, notes: "Say hello.\nThen go on." },
    { id: "two", text: "Two", kind: "page", w: 1920, h: 1080, html: TWO },
  ];
  await start(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
  await app.until("the pages are drawn", () => app.run(`document.querySelectorAll(".page-name").length === 2`));
  await app.run(`void document.querySelector(".save-all").click()`);
  await app.click(".menu .entry", "PowerPoint");
  const file = () => fs.readdirSync(app.data).find((f) => f.endsWith(".pptx"));
  await app.until("the file is there", () => file() && fs.statSync(path.join(app.data, file())).size > 0);
  const data = fs.readFileSync(path.join(app.data, file()));
  if (process.env.KEEP) fs.writeFileSync(process.env.KEEP, data);
  const zip = await JSZip.loadAsync(data);
  const read = (name) => zip.file(name).async("string");
  const textOf = (xml) =>
    [...xml.matchAll(/<a:p>(.*?)<\/a:p>/gs)].map((p) => [...p[1].matchAll(/<a:t>(.*?)<\/a:t>/gs)].map((t) => t[1]).join(""));
  const one = await read("ppt/slides/slide1.xml");
  const said = textOf(one);
  for (const line of ["手冲咖啡", "水温保持在 92 度，分三次注水。", "15 g", "咖啡粉", "GOOD MORNING", "45 grams", "Seen"])
    assert.ok(said.includes(line), `${line} in ${said}`);
  // What is no plain text stays in the picture alone.
  for (const word of ["Shines", "Turned", "In a drawing", "Cut off", "Quoted"]) assert.ok(!one.includes(word), word);
  assert.match(one, /<a:rPr[^>]* b="1"[^>]*>(?:(?!<\/a:rPr>).)*<\/a:rPr><a:t>92 度/s);
  assert.match(one, /srgbClr val="0000FF"><a:alpha val="50000"/i);
  assert.match(one, /typeface="Georgia"/);
  assert.match(textOf(await read("ppt/slides/slide2.xml")).join(), /Made by a script/);
  assert.match(await read("ppt/notesSlides/notesSlide1.xml"), /Say hello\./);
  const size = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(await read("ppt/presentation.xml"));
  assert.equal((size[1] / size[2]).toFixed(2), "1.78");
});
