// Projects whose folders have the same name: wherever one is named, the folder around it tells it from the other.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { folderApart, nameAmong } from "../src/ui/parts/path.ts";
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
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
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

test("once the other one is gone the name stands alone", async () => {
  await app.run(
    `[...document.querySelectorAll('.project')].find(p => p.title === ${JSON.stringify(back)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 90, clientY: 200 }))`,
  );
  await app.click(".context .entry", "移除项目");
  await app.see(".gone", `已移除 · back${path.sep}web`);
  await app.is(`${folders}.slice(0, 2)`, ["web", "demo"]);
});
