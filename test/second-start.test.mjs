// The app is started again while it runs, for the same data folder: the first window comes back, and nothing of it is lost.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import electron from "electron";
import { identity } from "../src/main/identity.ts";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "second-start-")));
const data = path.join(home, "data");
const project = path.join(home, "shop");
fs.mkdirSync(data);
fs.mkdirSync(project);
fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify({ projects: [project], lang: "zh" }));
const app = await openApp({ agent, data, inspect: true });
after(async () => {
  await app.close();
  clean(home);
});

/** Start it once more, to its end. */
const again = () =>
  new Promise((resolve) => {
    const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
    const child = spawn(electron, ["."], {
      env: { ...env, PURE_STUDIO_DATA: data, PURE_STUDIO_AGENT: agent, PURE_STUDIO_ASIDE: "1" },
      stdio: "ignore",
    });
    child.on("exit", resolve);
  });

test("a second start ends by itself and brings the first window back, with what it keeps", async () => {
  await app.see(".where");
  // What the first one keeps of this run, by its process.
  const kept = path.join(data, "snapshots", String(app.pid));
  fs.mkdirSync(kept, { recursive: true });
  const window = "require('electron').BrowserWindow.getAllWindows()[0]";
  await app.main(`${window}.minimize()`);
  await app.until("the window to be small", () => app.main(`${window}.isMinimized()`));
  assert.equal(await again(), 0);
  await app.until("the window to be back", async () => !(await app.main(`${window}.isMinimized()`)));
  assert.equal(await app.main("require('electron').BrowserWindow.getAllWindows().length"), 1);
  assert.ok(fs.existsSync(kept));
});

test("run from a checkout it is another app than the installed one, and a folder that is named goes first", () => {
  const [installed, dev] = [true, false].map((is) => identity(is, "/data", {}));
  assert.equal(installed.data, path.join("/data", "Pure Studio"));
  assert.notEqual(dev.data, installed.data);
  assert.notEqual(dev.id, installed.id);
  for (const is of [true, false]) assert.equal(identity(is, "/data", { PURE_STUDIO_DATA: "/mine" }).data, "/mine");
});
