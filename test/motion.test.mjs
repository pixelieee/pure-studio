// What comes and goes, with the animations on: nothing stays behind, and a change of mind half-way is fine.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
let app;

before(async () => {
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, motion: true });
});
after(async () => {
  await app.close();
  fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test("the sidebar leaves after its way out, and turns round when asked half-way", async () => {
  await app.see("nav");
  await app.key("b", 2);
  await app.see(".slide.leaving nav");
  await app.gone("nav");
  await app.key("b", 2);
  await app.see(".slide:not(.leaving) nav");
  await app.key("b", 2);
  await app.key("b", 2);
  await app.run("Promise.allSettled(document.getAnimations().filter(a => a.transitionProperty === 'width').map(a => a.finished))");
  assert.equal(await app.run("document.querySelector('nav').getBoundingClientRect().width"), 264);
});

test("new words fade in, and are plain text when the reply is done", async () => {
  await app.type("half");
  await app.key("Enter");
  await app.see(".prose .ink", "句");
  assert.equal(await app.run("document.querySelector('.prose').textContent"), "写到一半的句子");
  await app.click(".send");
  await app.see(".note", "已停止");
  await app.gone(".ink");
  assert.equal(await app.run("document.querySelector('.prose').textContent"), "写到一半的句子");
});
