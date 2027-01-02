// What an agent leaves the user to set in a page: what it may name, where the value stands, and the card with the fields.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { changed, changeFrom, toldOf } from "../src/shared/board.ts";
import { isRead, othersIn, sameBut, valueIn, withValue } from "../src/shared/tweaks.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

const CSS = `:root { --accent: #2563eb; --gap: 12px }
@media print { :root { --accent: black } }
[data-theme=dark] { --gap: 0px }
body { margin: 0 } p { color: var(--accent); margin: var(--gap); height: 30px } [data-dense=on] p { height: 20px } [data-dense="on"] { --gap: 3px }`;
const HTML = `<!doctype html><html lang="en" data-dense="off" data-count="2"><head><style>${CSS}</style></head><body><p>First</p><button onclick="this.textContent = 'Pressed'">Press</button><div id="by"></div><script>document.getElementById("by").textContent = "made " + document.documentElement.dataset.count</script></body></html>`;
const ACCENT = { name: "Accent", sets: "--accent" };
const GAP = { name: "Distance", sets: "--gap", from: 0, to: 40 };
const DENSE = { name: "Dense", sets: "data-dense", options: [{ value: "on" }, { value: "off" }] };
const COUNT = {
  name: "Count",
  sets: "data-count",
  options: [
    { name: "Two", value: "2" },
    { name: "Nine", value: "9" },
  ],
};
const page = (more = {}) => ({ id: "home", kind: "page", w: 500, h: 300, text: "Home", html: HTML, ...more });
const made = (more) => changed([], changeFrom([], { shapes: [page(more)] }));

test("a value is read and written where the page has it, and nothing else in the page changes", () => {
  assert.equal(valueIn(HTML, ACCENT), "#2563eb");
  assert.equal(withValue(HTML, ACCENT, "#ff0000"), HTML.replace("#2563eb", "#ff0000"));
  assert.equal(withValue(HTML, GAP, "20px"), HTML.replace("--gap: 12px", "--gap: 20px"));
  assert.equal(withValue(HTML, DENSE, "on"), HTML.replace('data-dense="off"', 'data-dense="on"'));
  // What would end its place is no value.
  assert.equal(withValue(HTML, ACCENT, "red} p{color:blue"), HTML);
  assert.equal(withValue(HTML, DENSE, 'on" onload="'), HTML);
  assert.equal(valueIn("<style>:root{--a:1}</style><style>@layer base{:root{--a:2}}</style>", { name: "A", sets: "--a" }), "2");
  // A switch that the page does not name is off, and gets its place with its first value.
  const DARK = { name: "Dark", sets: "data-dark", options: DENSE.options };
  const dark = withValue(HTML, DARK, "on");
  assert.deepEqual([valueIn(HTML, DARK), valueIn(dark, DARK)], ["off", "on"]);
  assert.equal(dark, HTML.replace("<html", '<html data-dark="on"'));
  assert.ok(sameBut([DARK], HTML, dark));
  assert.ok(sameBut([ACCENT, GAP], HTML, withValue(withValue(HTML, GAP, "1px"), ACCENT, "red")));
  assert.ok(!sameBut([ACCENT], HTML, withValue(HTML, GAP, "1px")));
  assert.deepEqual(
    [ACCENT, DENSE, COUNT].map((t) => isRead(HTML, t)),
    [false, false, true],
  );
});

test("a page with a dark look has two values, and the one that holds now is meant", () => {
  const DARK = { name: "Dark", sets: "data-theme", options: [{ value: "light" }, { value: "dark" }] };
  const light = HTML.replace("<html", '<html data-theme="light"');
  const dark = withValue(light, DARK, "dark");
  assert.deepEqual([valueIn(light, GAP), valueIn(dark, GAP), valueIn(dark, ACCENT)], ["12px", "0px", "#2563eb"]);
  const next = withValue(dark, GAP, "4px");
  assert.equal(next, dark.replace("--gap: 0px", "--gap: 4px"));
  assert.deepEqual(
    othersIn(next, dark, [ACCENT, GAP]).map(({ tweak, at }) => [tweak.sets, at.value, at.where]),
    [["--gap", "4px", "[data-theme=dark]"]],
  );
  assert.ok(sameBut([GAP, DARK], light, next));
  // How much a selector says counts before the order, and what is for a part of the page only, not at all.
  const css = '<style>html[data-theme="dark"]{--a:1}:root{--a:2}.x{--a:3}@media print{:root{--a:4}}</style>';
  assert.equal(valueIn(`<html data-theme="dark">${css}`, { name: "A", sets: "--a" }), "1");
  assert.equal(valueIn(`<html data-theme="light">${css}`, { name: "A", sets: "--a" }), "2");
});

test("an agent names what its page has, hears what is wrong, and reads what the user has set", () => {
  const board = made({ tweaks: [ACCENT, GAP, DENSE, COUNT] });
  assert.match(
    toldOf(board),
    /, tweaks: "Accent" --accent = #2563eb; "Distance" --gap = 12px; "Dense" data-dense = off; "Count" data-count = 2$/,
  );
  // One that is wrong is left out, and the page is drawn with the others.
  const refused = (tweak, why) => {
    const { put, amiss } = changeFrom([], { shapes: [page({ tweaks: [ACCENT, tweak] })] });
    assert.deepEqual([put[0].html, put[0].tweaks.map((t) => t.sets), amiss.length], [HTML, ["--accent"], 1]);
    assert.match(amiss[0], why);
  };
  refused({ name: "A", sets: "--other" }, /gives --other no value in a ":root" rule/);
  refused({ name: "A", sets: "data-other", from: 1, to: 2 }, /the html tag of the page has no data-other/);
  refused({ name: "A", sets: "data-dense" }, /only a variable can be a colour/);
  refused({ name: "A", sets: "--gap" }, /"12px" in the page, which is no colour/);
  refused({ ...ACCENT, from: 0, to: 9 }, /which is no number/);
  refused({ ...DENSE, options: [{ value: "a" }, { value: "b" }] }, /which is none of its options/);
  refused({ ...DENSE, options: [{ value: "a" }] }, /a list of 2 to 12/);
  refused({ ...DENSE, sets: "data-start" }, /"data-start" is taken/);
  // They go with the page, and one whose place is gone goes too.
  const next = (shape) => changed(board, changeFrom(board, { shapes: [{ id: "home", ...shape }] }))[0].tweaks?.map((t) => t.name);
  assert.deepEqual(next({ x: 9 }), ["Accent", "Distance", "Dense", "Count"]);
  assert.deepEqual(next({ replace: [{ old: ' data-count="2"', new: "" }] }), ["Accent", "Distance", "Dense"]);
  assert.equal(next({ tweaks: [] }), undefined);
  const two = changed(board, changeFrom(board, { shapes: [{ id: "other", kind: "page", of: "home", start: "x" }] }));
  assert.equal(two[1].tweaks.length, 4);
  assert.match(changeFrom(two, { shapes: [{ id: "other", tweaks: [] }] }).amiss[0], /shows the program of home/);
});

const frame = (name) => `document.querySelector('.a-page iframe:not(.works)[title="${name}"]')`;
const look = (name, prop) => `getComputedStyle(${frame(name)}.contentDocument.querySelector("p"))["${prop}"]`;
const kept = () => {
  const dir = path.join(app.data, "boards");
  return JSON.parse(
    fs.readFileSync(
      path.join(
        dir,
        fs.readdirSync(dir).find((f) => f.endsWith(".json")),
      ),
      "utf8",
    ),
  );
};
const slide = (to, done) =>
  app.run(
    `{ const s = document.querySelector(".slider"); s.value = ${to}; s.dispatchEvent(new Event("input", { bubbles: true })); ${done ? 's.dispatchEvent(new Event("change", { bubbles: true }));' : ""} }`,
  );

test("the card has a field for each: it shows at once in every page of the program, and is one step back", async () => {
  const shapes = [page({ tweaks: [ACCENT, GAP, DENSE, COUNT] }), { id: "other", kind: "page", of: "home", start: "x", text: "Other" }];
  await start(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
  await app.see(".end");
  await app.click(".page-name [aria-label='可调项 Home']");
  await app.see(".properties", "可调项");
  // Both stand there as their scripts have left them: what is tried on goes only to a page that is drawn.
  for (const name of ["Home", "Other"]) await app.is(`${frame(name)}?.contentDocument.getElementById("by")?.textContent`, "made 2");
  // Dragged, it is only tried on.
  await slide(30);
  await app.is(look("Home", "marginTop"), "30px");
  await app.is(look("Other", "marginTop"), "30px");
  await slide(20, true);
  await app.is("document.querySelector('.properties input[aria-label=Distance]').value", "20px");
  await app.click(".properties [role=switch]");
  await app.is(look("Other", "height"), "20px");
  // Dense, the page has another distance: the field is for that one then, and the first is as it was afterwards.
  const field = "document.querySelector('.properties input[aria-label=Distance]').value";
  await app.is(field, "3px");
  await slide(8, true);
  await app.is(look("Other", "marginTop"), "8px");
  await app.click(".properties [role=switch]");
  await app.is(field, "20px");
  await app.is(look("Home", "marginTop"), "20px");
  await app.click(".properties [role=switch]");
  await app.is(look("Home", "marginTop"), "8px");
  await app.click(".properties [role=switch]");
  await app.is(look("Home", "marginTop"), "20px");
  await app.until("it to be written down", () => /--gap: 20px/.test(kept()[0].html) && /--gap: 8px/.test(kept()[0].html));
  assert.match(kept()[1].html, /--gap: 20px/);
  // A script looks at this one: the page is begun anew for it.
  await app.is(`${frame("Home")}.contentDocument.getElementById("by").textContent`, "made 2");
  await app.click(".properties [role=radio]", "Nine");
  await app.is(`${frame("Home")}.contentDocument.getElementById("by").textContent`, "made 9");
  await app.key("z", 2);
  await app.is(`${frame("Home")}.contentDocument.getElementById("by").textContent`, "made 2");
  await app.is(look("Home", "marginTop"), "20px");
  await app.click("[aria-label='恢复默认值']");
  await app.is(look("Home", "marginTop"), "12px");
  await app.is(look("Home", "height"), "30px");
  await app.gone("[aria-label='恢复默认值']");
  await app.key("z", 2);
  await app.is(look("Home", "marginTop"), "20px");
});

test("a page that runs goes on with the new value, and the card is in nobody's way", async () => {
  await app.click(".properties [aria-label='关闭']");
  await app.gone(".properties");
  await app.click(".page-name [aria-label='单独查看 Home']");
  await app.see(".page-head");
  const works = await app.until("the page to run", () => app.run(`document.querySelector(".a-page iframe.works")?.src ?? ""`));
  const its = await app.page(works.split("://")[1]);
  await app.until("its button", () => its.run("!!document.querySelector('button')"));
  await its.run("document.querySelector('button').click()");
  await app.click(".page-head [aria-label='可调项']");
  await app.see(".properties");
  await app.until("the page to stand beside the card", () =>
    app.run(
      `document.querySelector(".a-page rect").getBoundingClientRect().right <= document.querySelector(".properties").getBoundingClientRect().left
        || document.querySelector(".a-page rect").getBoundingClientRect().top >= document.querySelector(".properties").getBoundingClientRect().bottom`,
    ),
  );
  await slide(33, true);
  await app.until("the value in the page", () => its.run("getComputedStyle(document.querySelector('p')).marginTop === '33px'"));
  assert.equal(await its.run("document.querySelector('button').textContent"), "Pressed");
  // With another tool it is held as it is now.
  await app.key("v");
  await app.is(look("Home", "marginTop"), "33px");
  await app.is(`${frame("Home")}.contentDocument.querySelector("button").textContent`, "Pressed");
  await app.key("z", 2);
  await app.until("the value from before", () => its.run("getComputedStyle(document.querySelector('p')).marginTop === '20px'"));
  await app.key("Escape");
  await app.gone(".properties");
  await app.see(".page-head");
});
