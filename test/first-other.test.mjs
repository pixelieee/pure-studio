// The first page for somebody who has no key for pure, but the agent of another maker: the window works with that alone.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { maker } from "./other-makers.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
execFileSync("git", ["init", "-q"], { cwd: project });
fs.writeFileSync(path.join(project, "new.txt"), "new\n");
const options = {
  agent,
  settings: { projects: [project], lang: "zh", theme: "light" },
  env: {
    FAKE_KEYS: path.join(project, "keys"),
    FAKE_ACP_HOME: project,
    PURE_STUDIO_MAKERS: JSON.stringify([maker("one", "One"), maker("two", "Two", "", { program: { name: "surely-not-there" } })]),
  },
};
let app;
before(async () => {
  app = await openApp(options);
});
after(async () => {
  await app.close();
  clean(project);
});
const picker = `document.querySelector(".bar .gives")?.innerText.replaceAll("\\n", " ")`;
const say = async (text) => {
  await app.type(text);
  await app.key("Enter");
};

test("the first page offers those that are here, beside the key", async () => {
  await app.see("h1", "欢迎使用 Pure Studio");
  await app.is(`[...document.querySelectorAll(".instead button")].map((b) => b.textContent)`, ["One"]);
  await app.click(".instead button", "One");
  await app.gone(".welcome");
  await app.is(picker, "One Model 1 高");
});

test("it does one task after the other, and pure is not asked to read what it changed", async () => {
  await say("work");
  await app.see(".prose", "Anything else?");
  await app.key("n", 2);
  await app.is(picker, "One Model 1 高");
  assert.equal(await app.run(`document.querySelectorAll(".welcome").length`), 0);
  await say("hello");
  await app.see(".prose", "You said: hello");
  // The changes of the project, with all that can be done with them.
  await app.key("d", 10);
  await app.see(".review .deal button", "提交");
  assert.equal(await app.run(`[...document.querySelectorAll(".deal button")].some((b) => b.textContent === "审查")`), false);
});

test("after the app was closed it begins with the same one, without the first page", async () => {
  await app.close(true);
  app = await openApp({ ...options, data: app.data });
  await app.is(picker, "One Model 1 高");
  assert.equal(await app.run(`document.querySelectorAll(".welcome").length`), 0);
});

test("whoever takes pure instead is asked for its key, and can go back", async () => {
  await app.key("n", 2);
  await app.click(".bar .gives");
  await app.click(".menu .entry", "换用其他 agent");
  await app.click(".beyond .entry", "pure");
  await app.see("h1", "欢迎使用 Pure Studio");
  await app.click(".instead button", "One");
  await app.is(picker, "One Model 1 高");
});
