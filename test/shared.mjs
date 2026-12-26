// One window for the tests of a file, in a project of its own. They run one after the other and leave it in use.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before } from "node:test";
import { openApp } from "./window.mjs";

/** The stand-in for pure. */
export const agent = path.join(import.meta.dirname, "fake-pure.mjs");
export const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
/** Where the stand-in keeps its conversations. */
export const store = path.join(project, "store");
fs.mkdirSync(store);
const mark = path.join(project, "mark");
export let app;

/** Open the window before the first test, and close it after the last. `more`: what else `openApp` is told. */
export function openShared(more = {}) {
  before(async () => {
    app = await openApp({
      agent,
      settings: { projects: [project], lang: "zh", theme: "dark" },
      env: { FAKE_MARK: mark, FAKE_STORE: store },
      ...more,
    });
  });
  after(async () => {
    await app.close();
    const saved = fs.existsSync(mark);
    fs.rmSync(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    assert.ok(saved, "every agent gets to save before the app is gone");
  });
}

/** Begin a task with these words. */
export async function start(text) {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.type(text);
  await app.key("Enter");
}
