// The properties of a part of a page on the board: they are changed by hand, for it alone or for all of its kind.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const CSS = `body{margin:0;background:#fff}
.card{display:block;width:200px;height:40px;margin:10px;padding:0 8px;border-radius:4px;color:#112233}
.list .card{font-size:14px}
.made{display:block;height:30px;border-radius:2px}`;
const HTML = `<!doctype html><html><head><style>${CSS}</style></head><body><div class="list"><b class="card">First</b><b class="card">Second</b><b class="card">Third</b></div><div id="by"></div><script>document.getElementById("by").innerHTML = '<i class="made">Made</i><i class="made">As well</i><i>Plain words</i>'</script></body></html>`;
const page = (id, more = {}) => ({ id, kind: "page", w: 500, h: 400, text: `Page ${id}`, html: HTML, ...more });
const frame = (id) => `document.querySelector('.a-page iframe[title="Page ${id}"]')`;
const styles = (id, of, name) =>
  `[...(${frame(id)}?.contentDocument?.querySelectorAll('${of}') ?? [])].map((e) => getComputedStyle(e)['${name}']).join()`;
const mouse = (type, x, y, more = {}) =>
  app.call("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: type === "mouseMoved" ? "none" : "left",
    buttons: type === "mousePressed" ? 1 : 0,
    clickCount: 1,
    ...more,
  });
/** A click on the part of a page that has these words. */
async function pick(id, words) {
  const at = await app.run(`(() => {
    const f = ${frame(id)}, on = f.getBoundingClientRect(), k = on.width / f.offsetWidth;
    const e = [...f.contentDocument.querySelectorAll("b, i")].find((o) => o.textContent === "${words}").getBoundingClientRect();
    return [on.x + (e.x + 20) * k, on.y + (e.y + e.height / 2) * k];
  })()`);
  await mouse("mouseMoved", ...at);
  await mouse("mousePressed", ...at);
  await mouse("mouseReleased", ...at);
  await app.see(".the-part > i");
}
const field = (name) => `.properties input[aria-label="${name}"]`;
const value = (name) => `document.querySelector('${field(name)}')?.value`;
async function set(name, to) {
  await app.run(`document.querySelector('${field(name)}').focus()`);
  await app.call("Input.insertText", { text: to });
  await app.key("Enter");
}
/** The HTML of a page as it is written down, once it says this. */
async function kept(id, says) {
  const dir = path.join(app.data, "boards");
  const html = () =>
    (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
      .filter((name) => name.endsWith(".json"))
      .flatMap((name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")))
      .find((s) => s.id === id)?.html ?? "";
  await app.until(`${says} to be written down`, () => says.test(html()));
  return html();
}

test("a number that is typed is of this part alone, shows at once where it is, and is one step back", async () => {
  await start(
    `browse! ${JSON.stringify([["board_edit", { shapes: [page("one"), page("two", { html: undefined, of: "one", start: "x" })] }]])}`,
  );
  await app.see(".end");
  await app.is(styles("one", ".made", "height"), "30px,30px");
  await pick("one", "First");
  await app.click(".part-acts button", "属性");
  await app.see(".properties", "First");
  await app.is(value("圆角"), "4");
  await app.run(`void (window.was = ${frame("one")})`);
  await set("圆角", "12");
  await app.is(styles("one", ".card", "borderTopLeftRadius"), "12px,4px,4px");
  // It was not loaded anew, and it is still chosen.
  await app.is(`was === ${frame("one")}`, true);
  await app.is(value("圆角"), "12");
  // A page that shows the same program follows, and stays one that shows it.
  await app.is(styles("two", ".card", "borderTopLeftRadius"), "12px,4px,4px");
  await kept("one", /<b class="card" style="border-radius: 12px;">First/);
});

test("steps by the keys are one step back together, and what is undone is seen in the field", async () => {
  await pick("one", "Second");
  await app.run(`document.querySelector('${field("字号")}').focus()`);
  await app.key("ArrowUp");
  await app.key("ArrowUp");
  await app.key("ArrowUp", 8);
  await app.is(styles("one", ".card", "fontSize"), "14px,26px,14px");
  await app.key("z", 2);
  await app.is(styles("one", ".card", "fontSize"), "14px,14px,14px");
  await app.is(value("字号"), "14");
  await app.is(styles("one", ".card", "borderTopLeftRadius"), "12px,4px,4px");
});

test("for all of a kind the rule of the kind changes, with more weight where another one would overrule it", async () => {
  await app.click(".properties .seg button", "同类 3 处");
  await app.is("document.querySelectorAll('.near-part').length", 2);
  await set("字号", "18");
  await app.is(styles("one", ".card", "fontSize"), "18px,18px,18px");
  await set("左右内边距", "20");
  await app.is(styles("one", ".card", "paddingRight"), "20px,20px,20px");
  const html = await kept("one", /\.card\{[^}]*font-size:18px\s*!important[^}]*padding-right/);
  assert.match(html, /\.card\{[^}]*padding:0 8px;[^}]*padding-right:20px(?!\s*!)/);
  assert.match(html, /\.list \.card\{font-size:14px\}/);
});

test("dragged by its name a number is tried on, and written down once", async () => {
  await pick("one", "Third");
  const [x, y] = await app.run(
    "(({ x, y, height }) => [x + 4, y + height / 2])([...document.querySelectorAll('.properties .drags')].find((e) => e.textContent === '圆角').getBoundingClientRect())",
  );
  await mouse("mousePressed", x, y);
  await mouse("mouseMoved", x + 20, y, { button: "left", buttons: 1 });
  await app.is(styles("one", ".card", "borderTopLeftRadius"), "12px,4px,14px");
  await app.is(value("圆角"), "14");
  await app.is(styles("two", ".card", "borderTopLeftRadius"), "12px,4px,4px");
  await mouse("mouseMoved", x + 32, y, { button: "left", buttons: 1 });
  await mouse("mouseReleased", x + 32, y);
  await app.is(styles("two", ".card", "borderTopLeftRadius"), "12px,4px,20px");
  await app.key("z", 2);
  await app.is(styles("one", ".card", "borderTopLeftRadius"), "12px,4px,4px");
});

test("a colour is chosen from those of the page, or typed", async () => {
  await app.click(".properties [aria-label='颜色']");
  await app.see(".swatches [aria-label='#112233']");
  await app.is("document.activeElement.ariaLabel", "颜色 色值");
  await app.call("Input.insertText", { text: "c00" });
  await app.key("Enter");
  await app.is(styles("one", ".card", "color"), "rgb(17, 34, 51),rgb(17, 34, 51),rgb(204, 0, 0)");
  await app.see(".properties [aria-label='颜色']", "CC0000");
});

test("what a script makes is changed by its kind, and where it has none it says what can be done", async () => {
  await pick("one", "Made");
  await app.see(".properties p", "同类的 2 处");
  await set("圆角", "9");
  await app.is(styles("one", ".made", "borderTopLeftRadius"), "9px,9px");
  await app.is(value("圆角"), "9");
  await kept("one", /\.made\{[^}]*border-radius:9px/);
  await pick("one", "Plain words");
  await app.see(".properties p", "无法直接修改");
  await app.is("document.querySelectorAll('.properties input').length", 0);
  await app.click(".properties [aria-label='关闭']");
  await app.gone(".properties");
});
