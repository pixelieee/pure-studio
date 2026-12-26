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
  // The page itself takes note: on a busy machine the way out can be over between two looks from here.
  await app.run(`(() => {
    window.left = false;
    const look = () => { window.left ||= !!document.querySelector(".slide.leaving nav"); };
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true });
  })()`);
  await app.key("b", 2);
  await app.gone("nav");
  assert.equal(await app.run("left"), true);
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

test("a row that goes home fades in there, and the rows it leaves glide", async () => {
  await app.run(`(() => {
    const play = Element.prototype.animate;
    window.moved = [];
    Element.prototype.animate = function (frames, how) {
      if (this.dataset.glide) moved.push([this.dataset.glide, Object.keys(frames)[0]]);
      return play.call(this, frames, how);
    };
  })()`);
  await app.see("nav .group", "进行中");
  await app.key("n", 2);
  await app.gone("nav .group", "进行中");
  const moved = await app.run("moved");
  assert.ok(moved.some(([name, how]) => name === "projects" && how === "transform"));
  assert.equal(moved.filter(([, how]) => how === "opacity").length, 1);
  await app.until(
    "all at rest",
    async () => (await app.run("document.querySelector('.projects').getAnimations({ subtree: true }).length")) === 0,
  );
});

test("the way back to the end is a glide, and the reader can stop it", async () => {
  await app.type("long");
  await app.key("Enter");
  await app.see(".end");
  // The places it passes, until it has stood still for a while.
  const go = (stop) =>
    app.run(`new Promise((done) => {
      const box = document.querySelector(".talk");
      box.scrollTop = 0;
      const seen = [];
      let still = 0;
      requestAnimationFrame(function begin() {
        const button = document.querySelector(".newest");
        if (!button) return requestAnimationFrame(begin);
        button.click();
        requestAnimationFrame(function look() {
          const at = Math.round(box.scrollTop);
          still = seen.at(-1) === at ? still + 1 : 0;
          if (!still) seen.push(at);
          if (${stop} && seen.length === 3) box.dispatchEvent(new WheelEvent("wheel"));
          if (still > 12) done({ places: seen.length, left: Math.round(box.scrollHeight - box.scrollTop - box.clientHeight) });
          else requestAnimationFrame(look);
        });
      });
    })`);
  const whole = await go(false);
  assert.ok(whole.places > 4, `it was there after ${whole.places} steps`);
  assert.ok(whole.left <= 1, `${whole.left} px short of the end`);
  const stopped = await go(true);
  assert.ok(stopped.left > 1, "it went on");
});
