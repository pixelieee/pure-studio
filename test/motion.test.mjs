// What comes and goes, with the animations on: nothing stays behind, and a change of mind half-way is fine.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
let app;

before(async () => {
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" }, motion: true });
});
after(async () => {
  await app.close();
  clean(project);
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
  await app.run("Promise.allSettled(document.getAnimations().filter(a => a.transitionProperty === 'transform').map(a => a.finished))");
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

test("on the way to the whole width no card of a worker lies over another", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.type("swarm it");
  await app.key("Enter");
  await app.see(".ask");
  if (!(await app.run("!!document.querySelector('.review')"))) await app.click("header .aside");
  await app.see(".node.is-waiting");
  const touching = await app.run(`new Promise((done) => {
    let most = 0;
    let frames = 0;
    const look = () => {
      const all = [...document.querySelectorAll(".node")].map((e) => e.getBoundingClientRect());
      const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      most = Math.max(most, all.filter((a, i) => all.slice(i + 1).some((b) => over(a, b))).length);
      if (++frames < 40) requestAnimationFrame(look);
      else done(most);
    };
    document.querySelector(".widen").click();
    look();
  })`);
  assert.equal(touching, 0);
  await app.is("document.querySelector('.crew').matches('.roomy')", true);
  await app.call("Emulation.clearDeviceMetricsOverride");
});

test("a pane that is closed and opened at once reads the changes again", async () => {
  execFileSync("git", ["init", "-q"], { cwd: project });
  fs.writeFileSync(path.join(project, "first.txt"), "new\n");
  await app.key("d", 10);
  await app.see(".review [data-path='first.txt']");
  fs.writeFileSync(path.join(project, "later.txt"), "new\n");
  await app.run(`(() => {
    const button = document.querySelector("header .aside");
    button.click();
    requestAnimationFrame(() => requestAnimationFrame(() => button.click()));
  })()`);
  await app.see(".review [data-path='later.txt']");
});

test("a side that opens lays the page out once, and what is on it glides there", async () => {
  await app.type("wide");
  await app.key("Enter");
  await app.see(".front .item");
  await app.until(
    "all at rest",
    async () =>
      (await app.run(
        "document.querySelector('main').getAnimations({ subtree: true }).filter((a) => a.id || a.transitionProperty).length",
      )) === 0,
  );
  /** What the page is while the animations stand still at `at` ms, and at its end. */
  const half = (at) =>
    app.run(`(() => {
      const moves = document.getAnimations().filter((a) => a.playState === "running" && a.timeline === document.timeline && Number.isFinite(a.effect.getComputedTiming().endTime));
      for (const a of moves) { a.pause(); a.currentTime = ${at}; }
      const { x, width } = document.querySelector(".front").getBoundingClientRect();
      const main = document.querySelector("main");
      const is = [width, x, main.scrollLeft, !!main.dataset.glides];
      for (const a of moves) a.finish();
      return is;
    })()`);
  const rest = () => app.run("(({ x, width }) => [width, x])(document.querySelector('.front').getBoundingClientRect())");
  const was = await rest();
  await app.key("b", 2);
  const [width, x, , glides] = await half(60);
  await app.gone("nav");
  const [then, left] = await rest();
  assert.ok(then > was[0]);
  assert.equal(width, then, "as wide as it will be");
  assert.ok(x > left, `${x} is on the way to ${left}`);
  assert.equal(glides, true);
  await app.is("document.querySelector('main').dataset.glides", undefined);
  await app.key("b", 2);
  await app.see(".slide:not(.leaving) nav");
  await half(60);
  // What gets the focus on its way in does not scroll the page to it.
  await app.click("header .aside");
  const [, , scrolled] = await half(60);
  assert.equal(scrolled, 0);
});

test("the settings go where they came from: in the middle of the window", async () => {
  await app.key(",", 2);
  await app.see(".prefs[open] h1");
  const [x, y] = await app.run(`new Promise((done) => {
    const dialog = document.querySelector(".prefs");
    new MutationObserver(() => {
      const box = dialog.firstElementChild.getBoundingClientRect();
      done([box.left + box.width / 2 - innerWidth / 2, box.top + box.height / 2 - innerHeight / 2]);
    }).observe(dialog, { attributeFilter: ["open"] });
    dialog.querySelector(":scope > div > .round").click();
  })`);
  assert.ok(Math.abs(x) < 2 && Math.abs(y) < 12, `off by ${x}, ${y}`);
  await app.gone(".prefs");
});
