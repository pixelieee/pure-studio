// The app's own files: one that is damaged is kept, and nothing is written over what can't be read.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { Boards } from "../src/main/board/board-store.ts";
import { Kept } from "../src/main/guests/kept.ts";
import { readSettings, writeSettings } from "../src/main/system/settings.ts";
import { clean } from "./clean.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kept-"));
after(() => clean(dir));
const note = (id) => ({ kind: "note", id, x: 0, y: 0, w: 180, h: 100, text: id });

test("a damaged board is told of once and kept, and drawing goes on on an empty one", async () => {
  const boards = new Boards(dir);
  const whose = { task: "t", session: "one" };
  const file = path.join(dir, "one.json");
  await boards.keep(whose, [note("a"), note("b")]);
  const cut = fs.readFileSync(file, "utf8").slice(0, -5);
  fs.writeFileSync(file, cut);
  await assert.rejects(boards.read(whose), /damaged/);
  assert.deepEqual(await boards.read(whose), []);
  await boards.edit(whose, () => ({ put: [note("c")], remove: [] }));
  assert.deepEqual(
    (await boards.read(whose)).map((s) => s.id),
    ["c"],
  );
  assert.equal(fs.readFileSync(`${file}.old`, "utf8"), cut);
});

test("a board that can't be read now is neither empty nor written over", async () => {
  const boards = new Boards(dir);
  const whose = { task: "t", session: "two" };
  // Reading a folder fails on every system, as a file does that another program holds.
  fs.mkdirSync(path.join(dir, "two.json"));
  await assert.rejects(boards.read(whose));
  await assert.rejects(boards.keep(whose, [note("a")]));
  assert.ok(fs.statSync(path.join(dir, "two.json")).isDirectory());
  assert.ok(!fs.existsSync(path.join(dir, "two.json.new")));
});

test("damaged settings, and a damaged list of conversations, are kept beside the new ones", () => {
  const settings = path.join(dir, "settings.json");
  fs.writeFileSync(settings, '{"projects": ["C:/');
  const read = readSettings(settings);
  assert.deepEqual(read.projects, []);
  writeSettings(settings, { ...read, size: 1 });
  assert.equal(fs.readFileSync(`${settings}.old`, "utf8"), '{"projects": ["C:/');
  const list = path.join(dir, "guests.json");
  fs.writeFileSync(list, "[{");
  new Kept(list).put({ agent: "a", session: "s", cwd: dir, title: "t", updated: 1 });
  assert.equal(new Kept(list).in(dir).length, 1);
  assert.equal(fs.readFileSync(`${list}.old`, "utf8"), "[{");
});
