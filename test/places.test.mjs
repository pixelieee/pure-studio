// Where a task works, as the window says it: long names keep their ends, the branch, the menu of the projects.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { age } from "../src/ui/words.ts";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "places-"));
const long = "the-shop-of-the-customer-with-a-very-long-name";
const [web, api] = ["web", "api"].map((end) => path.join(root, `${long}-${end}`));
const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: web });
let app;

before(async () => {
  for (const p of [web, api]) fs.mkdirSync(p);
  git("init", "-qb", "main");
  git("commit", "-qm", "a", "--allow-empty");
  app = await openApp({ agent, settings: { projects: [web, api], lang: "zh" } });
  await app.see(".pick", "fake-1");
});
after(async () => {
  await app?.close();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/** Whether the end of a name is inside its box, and its middle is not all there. */
const cutInside = (selector) =>
  app.run(`(() => {
    const all = document.querySelector(${JSON.stringify(selector)});
    const [, head, tail] = all.querySelector(".middle").children;
    return head.scrollWidth > head.clientWidth && tail.getBoundingClientRect().right <= all.getBoundingClientRect().right + 1;
  })()`);

test("times are short", () => {
  const now = Date.now();
  assert.equal(age(now - 3 * 60_000, now, "zh"), "3 分");
  assert.equal(age(now - 3 * 3_600_000, now, "zh"), "3 小时");
  assert.equal(age(now - 3 * 60_000, now, "en"), "3m");
});

test("the new task is marked while it is in front", async () => {
  await app.is("document.querySelector('.row.strong').ariaCurrent", "true");
  // Its edge has room below the title bar.
  await app.is(
    "document.querySelector('.row.strong').getBoundingClientRect().y - document.querySelector('nav').getBoundingClientRect().y >= 3",
    true,
  );
  await app.type("which of the two shops has the wrong total in its cart, and why");
  await app.key("Enter");
  await app.see(".end");
  await app.is("document.querySelector('.row.strong').ariaCurrent", "false");
});

test("two long names differ at their ends, and the ends stay", async () => {
  // Read aloud it is one word.
  await app.is("document.querySelector('nav .folder .middle :not([aria-hidden])').textContent", path.basename(web));
  assert.equal(await cutInside("nav .folder"), true);
  // In a small window the project gives way, not the name of the task; in the smallest it stands in the sidebar only.
  const size = (width) => app.call("Emulation.setDeviceMetricsOverride", { width, height: 480, deviceScaleFactor: 1, mobile: false });
  const places = () =>
    app.run(
      "['.crumb', 'header .title .cut', 'header .changes'].map(s => document.querySelector(s).getBoundingClientRect()).map(({ width, right }) => ({ width, right }))",
    );
  try {
    await size(800);
    assert.equal(await cutInside(".crumb"), true);
    const [project, task] = await places();
    assert.ok(project.width > 80 && task.width > 80, `${project.width} and ${task.width}`);
    await size(720);
    const [gone, alone, last] = await places();
    assert.ok(gone.width === 0 && alone.width > 120, `${gone.width} and ${alone.width}`);
    assert.ok(last.right <= 720 - 140, "the buttons of the system keep their room");
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

test("the branch stands beside the project, also when it was changed elsewhere", async () => {
  await app.key("n", 2);
  await app.see(".branch", "main");
  git("switch", "-qc", "feat/other");
  await app.run("dispatchEvent(new Event('focus'))");
  await app.see(".branch", "feat/other");
});

test("the menu of the projects: names, quiet paths, and at the end the way to another folder", async () => {
  await app.click(".where .pick");
  await app.see(".places .entry", "api");
  assert.equal(await app.run("document.querySelector('.places hr + .entry').textContent"), "打开文件夹");
  assert.equal(await app.run("document.querySelector('.places').lastElementChild.textContent"), "打开文件夹");
  assert.equal(await app.run("document.querySelectorAll('.places .entry .icon').length"), 4); // three signs and a tick
  // Beside a name stands where it is, not the name again.
  assert.equal(await app.run("document.querySelector('.places .also .middle > :first-child').textContent"), root);
  // No repository, no branch.
  await app.click(".places .entry", "-api");
  await app.gone(".branch");
});
