// Workers that have a copy of the project each: what is asked, read and listed of them is in there, not in the project.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { Copies } from "../src/main/project/worker-copies.ts";
import { linesOf } from "../src/ui/crew/before.ts";
import { copyOf, overhear } from "../src/ui/crew/talks.ts";
import { clean } from "./clean.mjs";
import { app, openShared, project } from "./shared.mjs";

openShared();

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "studio-copies-"));
const [left, right, other] = ["left", "right", "other"].map((n) => path.join(folder, n));
before(() => {
  for (const [dir, text] of [
    [project, "in the project\n"],
    [left, "in the left copy\n"],
    [right, "in the copy\nold line\n"],
    [other, "of nobody\n"],
  ]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "a.txt"), text);
  }
  fs.writeFileSync(path.join(project, "copies.txt"), `${left}\n${right}`);
});
after(() => clean(folder));

const read = (dir) => app.run(`window.studio.read(${JSON.stringify(dir)}, "a.txt").then((f) => f.text, () => "no")`);

test("a worker that asks to write a file: what would change is told from the file in its copy", async () => {
  await app.key("n", 2);
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.type("swarm in copies");
  await app.key("Enter");
  await app.see(".ask .change", "new line");
  await app.is(
    "[...document.querySelectorAll('.ask .change .del, .ask .change .add')].map((e) => e.lastChild.innerText).join()",
    "old line,new line",
  );
  await app.click(".ask .change .link", "a.txt");
  await app.see(".reads", "old line");
  await app.see(".sub.path", "单独副本 / a.txt");
});

test("its conversation says that it has a copy, and a file in it opens from there", async () => {
  await app.click(".ask button", "允许");
  await app.gone(".ask");
  await app.click(".mates .row", "left");
  await app.see("header .apart", "单独副本");
  await app.click(".step .link", "a.txt");
  await app.see(".reads", "in the left copy");
  await app.click("header button", "swarm in copies");
  await app.gone("header .apart");
});

test("the same file in two copies is two files in the list", async () => {
  await app.tab("Swarm");
  await app.click(".lists button", "文件");
  const rows = "[...document.querySelectorAll('.wrote .row')].map((e) => `${e.title}:${e.querySelector('.who-did').title}`).join()";
  await app.is(rows, `${path.join(left, "a.txt")}:left,${path.join(right, "a.txt")}:right`);
  await app.see(".wrote .where-is", "单独副本");
});

test("only a copy that the agent told of can be looked into", async () => {
  assert.deepEqual([await read(left), await read(other), await read(folder)], ["in the left copy\n", "no", "no"]);
});

test("a conversation that is opened again knows the copies of its workers", () => {
  const worker = { name: "left", role: "general", state: "done", began: 1, ended: 2, worktree: left };
  const talks = overhear({}, linesOf([worker], new Map()));
  assert.deepEqual([copyOf(talks, "agent/left/helper"), copyOf(talks, "agent")], [left, undefined]);
  const copies = new Copies();
  copies.listed([worker, null, { worktree: "not/whole" }]);
  assert.deepEqual(
    [left, "not/whole", other].map((d) => copies.has(d)),
    [true, false, false],
  );
});
