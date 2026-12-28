// Projects whose folders have the same name: wherever one is named, the folder around it tells it from the other.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { folderApart, nameAmong } from "../src/ui/parts/path.ts";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "names-"));
const long = "the-shop-of-the-customer-with-a-very-long-name";
const [shop, back, demo, far] = ["shop/web", "back/web", "demo", `one/${long}`].map((p) => path.join(root, p));
const branch = "feature/a-very-long-branch-name-for-the-billing-rewrite";
const other = path.join(root, "two", long);
let app;

before(async () => {
  for (const p of [shop, back, demo, far, other]) fs.mkdirSync(p, { recursive: true });
  for (const p of [shop, far]) execFileSync("git", ["init", "-qb", branch], { cwd: p });
  app = await openApp({ agent, settings: { projects: [shop, back, demo, far, other], lang: "zh" } });
  await app.see(".pick", "fake-1");
});
after(async () => {
  await app?.close();
  clean(root);
});

const folders = "[...document.querySelectorAll('nav .folder')].slice(0, 3).map(p => p.textContent)";

test("a name that others have too comes with as much of its folder as it takes", () => {
  const all = ["C:\\a\\shop\\web", "C:\\a\\back\\web", "D:\\b\\back\\web", "C:\\a\\demo"];
  assert.deepEqual(
    all.map((p) => folderApart(p, all)),
    ["shop", "a\\back", "b\\back", ""],
  );
  assert.equal(nameAmong("/x/shop/web", ["/x/shop/web", "/x/web"]), "shop/web");
  assert.equal(nameAmong("/x/demo", ["/x/shop/web", "/x/web"]), "demo");
});

test("in the list, on the start page, in the title and in the search", async () => {
  await app.is(folders, ["web shop", "web back", "demo"]);
  await app.see(".where .pick", "web shop");
  await app.type("which of the two");
  await app.key("Enter");
  await app.see(".end");
  await app.is("document.querySelector('.crumb').textContent", "web shop");
  await app.key("k", 2);
  await app.see(".hit", `shop${path.sep}web`);
  await app.key("Escape");
  await app.gone(".find");
});

test("beside a long branch the project keeps its name, and its menu begins where its button does", async () => {
  await app.key("n", 2);
  await app.see(".branch", "feature");
  // Also a part of a pixel too little cuts a word.
  const whole = (s) =>
    app.run(`(() => {
      const [box, text] = [document.querySelector(${JSON.stringify(s)}), new Range()];
      text.selectNodeContents(box);
      return text.getBoundingClientRect().width <= box.getBoundingClientRect().width + 0.01;
    })()`);
  const box = (s) =>
    app.run(`(({ left, right, width }) => ({ left, right, width }))(document.querySelector(${JSON.stringify(s)}).getBoundingClientRect())`);
  await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  try {
    assert.ok(await whole(".where .named .cut"), "the name");
    assert.ok(await whole(".where .named small"), "its folder");
    assert.equal(await whole(".branch .middle > :nth-child(2)"), false, "the branch gives way");
    await app.click(".where .pick");
    await app.see(".places .entry", "demo");
    const [button, menu] = [await box(".where .pick"), await box(".where .menu")];
    assert.ok(Math.abs(menu.left - button.left) <= 4 && menu.right <= 720, `${menu.left} to ${menu.right}, the button at ${button.left}`);
    await app.click(".places .entry", "-name");
    await app.see(".where .pick", long);
    await app.see(".branch", "feature");
    assert.ok(await whole(".where .named small"), "the folder stays beside a long name");
    assert.ok((await box(".where .pick")).width > 180, "a long name has the most of the room");
    const [frame, last] = [await box(".where"), await box(".branch")];
    assert.ok(last.right <= frame.right, "and nothing sticks out");
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

test("once the other one is gone the name stands alone", async () => {
  await app.run(
    `[...document.querySelectorAll('.project')].find(p => p.title === ${JSON.stringify(back)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 90, clientY: 200 }))`,
  );
  await app.click(".context .entry", "移除项目");
  await app.see(".gone", `已移除 · back${path.sep}web`);
  await app.is(`${folders}.slice(0, 2)`, ["web", "demo"]);
});

test("in a narrow window the title bar has room for the task", async () => {
  await app.run(
    `document.querySelector('.project[data-glide=' + JSON.stringify(${JSON.stringify(far)}) + "] [aria-label='新任务']").click()`,
  );
  await app.see(".where .pick", long);
  await app.type("which task has a name as long as this one");
  await app.key("Enter");
  await app.see(".end");
  const width = "document.querySelector('header .pick.title .cut').getBoundingClientRect().width";
  try {
    for (const w of [800, 720, 576]) {
      await app.call("Emulation.setDeviceMetricsOverride", { width: w, height: 480, deviceScaleFactor: 1, mobile: false });
      await app.is(`innerWidth === ${w} && ${width} >= 72`, true);
      await app.is("document.querySelector('header .crumb').getClientRects().length > 0", w === 800);
    }
    // The room counts, not the window: without the sidebar there is enough, and nothing else names the project.
    await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
    // It was put away at 576, and the key does the other thing until it is back.
    await app.see("nav");
    await app.key("b", 2);
    await app.gone("nav");
    await app.is(`document.querySelector('header .crumb').getClientRects().length > 0 && ${width} >= 72`, true);
    await app.key("b", 2);
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});
