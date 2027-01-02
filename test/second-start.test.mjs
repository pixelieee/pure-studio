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

test("closed while a task runs it goes out of sight, the task goes on, and a second start brings it back", async () => {
  const window = "require('electron').BrowserWindow.getAllWindows()[0]";
  const seen = () => app.main(`${window}.isVisible()`);
  await app.type("wait");
  await app.key("Enter");
  await app.see(".send[aria-label=停止]");
  // As the system does it; `window.close()` in the page would end the page without asking.
  await app.main(`${window}.close()`);
  await app.until("the window to be out of sight", async () => !(await seen()));
  await app.see(".send[aria-label=停止]");
  assert.equal(await again(), 0);
  await app.until("the window to be back", seen);
  await app.see(".send[aria-label=停止]");
});

test("with the setting off, closing it ends the app, and the agent with it", async () => {
  const mark = path.join(home, "mark");
  const other = await openApp({
    agent,
    inspect: true,
    env: { FAKE_MARK: mark },
    settings: { projects: [project], lang: "zh", stay: false },
  });
  await other.type("wait");
  await other.key("Enter");
  await other.see(".send[aria-label=停止]");
  // Closed from here, with a debugger on its main process, it would not end. So: nothing holds the closing back, and then it closes.
  const held = await other.main(
    "(() => { let held = false; require('electron').BrowserWindow.getAllWindows()[0].emit('close', { preventDefault: () => { held = true; } }); return held; })()",
  );
  assert.equal(held, false);
  other.leave();
  void other.run("window.close()").catch(() => {});
  await other.ended;
  assert.ok(fs.existsSync(mark), "the agent saved before it went");
});

test("run from a checkout it is another app than the installed one, and a folder that is named goes first", () => {
  const [installed, dev] = [true, false].map((is) => identity(is, "/data", {}));
  assert.equal(installed.data, path.join("/data", "Pure Studio"));
  assert.notEqual(dev.data, installed.data);
  assert.notEqual(dev.id, installed.id);
  for (const is of [true, false]) assert.equal(identity(is, "/data", { PURE_STUDIO_DATA: "/mine" }).data, "/mine");
});
