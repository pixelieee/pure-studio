// A file in the pane: the tree of the files beside it, and what it looks like against how it is written.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project, start } from "./shared.mjs";

openShared();
test("a project with files", async () => {
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
    fs.writeFileSync(path.join(project, name), text);
  };
  put("README.md", "# 商店\n\n一个**小**项目。\n");
  put("logo.svg", '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><title>标</title><circle cx="20" cy="20" r="18"/></svg>');
  put("src/cart.js", "export const total = 1;\n");
  await start("which one");
  await app.see(".end");
  await app.click("header .aside");
  await app.click(".opener", "文件");
});

const leaf = (name) => app.click(".files-aside .leaf", name);

test("in a pane that is wide enough the tree stands beside the file, and leads from one to the next", async () => {
  await app.click(".sheet .leaf", "README.md");
  await app.see(".paper", "商店");
  assert.equal(await app.run("document.querySelector('.files-aside').checkVisibility()"), false, "no room for both");
  await app.click('.path [aria-label="文件树"]');
  await app.see(".files-aside .leaf", "src");
  await app.see(".paper", "商店");
  await leaf("src");
  await leaf("cart.js");
  await app.see(".sheet:not([hidden]) .source", "export const total");
  await app.is("document.querySelector('.files-aside [aria-current=true] .cut').innerText", "cart.js");
  if (process.env.SHOT) await app.shot(`${process.env.SHOT}-1.png`);
  await app.click('.sheet:not([hidden]) .path [aria-label="文件树"]');
  await app.gone(".files-aside");
  await app.click('.sheet:not([hidden]) .path [aria-label="文件树"]');
  await app.see(".files-aside .leaf", "src");
});

test("Markdown and a drawing are shown as they are meant, or as they are written", async () => {
  await leaf("README.md");
  await app.see(".sheet:not([hidden]) .paper strong", "小");
  await app.click(".sheet:not([hidden]) .path .seg button", "源码");
  await app.see(".sheet:not([hidden]) .source", "一个**小**项目");
  if (process.env.SHOT) await app.shot(`${process.env.SHOT}-2.png`);
  await leaf("logo.svg");
  await app.see(".sheet:not([hidden]) .image", "");
  await app.click(".sheet:not([hidden]) .path .seg button", "源码");
  await app.see(".sheet:not([hidden]) .source", "<title>标</title>");
  await leaf("README.md");
  await app.see(".sheet:not([hidden]) .source", "一个**小**项目");
  await leaf("cart.js");
  await app.see(".sheet:not([hidden]) .source", "export");
  await app.is("document.querySelectorAll('.sheet:not([hidden]) .path .seg').length", 0);
});
