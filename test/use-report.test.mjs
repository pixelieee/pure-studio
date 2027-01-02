// The usage page while a task is at work: it counts again, and not all the time.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { restAfter } from "../src/ui/settings/usage/use-report.ts";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

test("counting rests much longer than it took", () => {
  assert.deepEqual([5, 1000, 5000, 60_000].map(restAfter), [10_000, 20_000, 100_000, 120_000]);
});

test("when a task ends, what it used is on the page without another look", async () => {
  await start("meanwhile");
  await app.key(",", 2);
  await app.click("nav .row", "用量");
  const sum = () => app.run("document.querySelector('.spent strong').textContent");
  await app.see(".spent strong");
  const before = await sum();
  fs.writeFileSync(path.join(project, "used.txt"), "90000000");
  fs.writeFileSync(path.join(project, "come.txt"), "");
  await app.until("another sum", async () => (await sum()) !== before);
  assert.match(await sum(), /M$/);
  await app.see(".columns");
});
