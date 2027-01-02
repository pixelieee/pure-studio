// What an agent leaves the user to set in a page: what it may name, where the value stands, and the card with the fields.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { changed, changeFrom, toldOf } from "../src/shared/board.ts";
import { isRead, sameBut, valueIn, withValue } from "../src/shared/tweaks.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

const CSS = `:root { --accent: #2563eb; --gap: 12px }
@media print { :root { --accent: black } }
[data-theme=dark] { --gap: 0px }
body { margin: 0 } p { color: var(--accent); margin: var(--gap); height: 30px } [data-dense=on] p { height: 20px }`;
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
  assert.ok(sameBut([ACCENT, GAP], HTML, withValue(withValue(HTML, GAP, "1px"), ACCENT, "red")));
  assert.ok(!sameBut([ACCENT], HTML, withValue(HTML, GAP, "1px")));
  assert.deepEqual(
    [ACCENT, DENSE, COUNT].map((t) => isRead(HTML, t)),
    [false, false, true],
  );
});

test("an agent names what its page has, hears what is wrong, and reads what the user has set", () => {
  const board = made({ tweaks: [ACCENT, GAP, DENSE] });
  assert.match(toldOf(board), /, tweaks: "Accent" --accent = #2563eb; "Distance" --gap = 12px; "Dense" data-dense = off$/);
  const refused = (tweak, why) => assert.throws(() => made({ tweaks: [tweak] }), why);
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
  assert.deepEqual(next({ x: 9 }), ["Accent", "Distance", "Dense"]);
  assert.deepEqual(next({ replace: [{ old: " --gap: 12px ", new: "" }] }), ["Accent", "Dense"]);
  assert.equal(next({ tweaks: [] }), undefined);
  const two = changed(board, changeFrom(board, { shapes: [{ id: "other", kind: "page", of: "home", start: "x" }] }));
  assert.equal(two[1].tweaks.length, 3);
  assert.throws(() => changeFrom(two, { shapes: [{ id: "other", tweaks: [] }] }), /shows the program of home/);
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
  // Dragged, it is only tried on.
  await slide(30);
  await app.is(look("Home", "marginTop"), "30px");
  await app.is(look("Other", "marginTop"), "30px");
  await slide(20, true);
  await app.is("document.querySelector('.properties input[aria-label=Distance]').value", "20px");
  await app.click(".properties [role=switch]");
  await app.is(look("Other", "height"), "20px");
  await app.until("it to be written down", () => /--gap: 20px/.test(kept()[0].html) && /data-dense="on"/.test(kept()[0].html));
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
