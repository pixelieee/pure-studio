import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AgentProcess } from "../src/main/agent-process.ts";
import { changesOf } from "../src/main/changes.ts";
import { checkSettings, readSettings, writeSettings } from "../src/main/settings.ts";
import { parseLine } from "../src/shared/protocol.ts";

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "main-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
};

test("lines that are not ours are left out", () => {
  for (const line of ["", "npm warn", "[1]", "null", '{"a":1}', '{"event":{"x":1}}']) assert.equal(parseLine(line), undefined);
  assert.equal(parseLine('{"seq":1,"agent":"agent","time":5,"event":{"type":"text","delta":"a"}}').kind, "event");
  assert.deepEqual(parseLine('{"type":"state","req":3}'), { kind: "reply", type: "state", req: 3, body: { type: "state", req: 3 } });
});

const fake = path.join(import.meta.dirname, "fake-pure.mjs");
const open = (cwd) => {
  const lines = [];
  let p;
  const end = new Promise((resolve) => {
    p = new AgentProcess({ command: process.execPath, args: [fake], env: process.env }, cwd, (l) => lines.push(l), resolve);
  });
  return { p, lines, end };
};

test("replies go to who asked, in any order; an error reply rejects", async (t) => {
  const { p, lines, end } = open(folder(t));
  const [state, sessions] = await Promise.all([p.ask({ type: "state" }), p.ask({ type: "sessions" })]);
  assert.deepEqual([state.model, sessions.sessions.length], ["fake-1", 1]);
  await assert.rejects(p.ask({ type: "open", id: "none" }), /no such session/);
  assert.deepEqual(
    lines.map((l) => l.type),
    ["ready"],
  );
  await p.stop();
  assert.equal(await end, "");
  await assert.rejects(p.ask({ type: "state" }), /stopped/);
});

test("a process that dies says why, and nobody waits for it for ever", async (t) => {
  const { p, end } = open(folder(t));
  await p.ask({ type: "state" });
  p.send({ type: "prompt", content: "crash" });
  const asked = assert.rejects(p.ask({ type: "state" }));
  assert.equal(await end, "out of luck");
  await asked;
});

test("a command that does not exist ends with a reason", async (t) => {
  const why = await new Promise(
    (resolve) => new AgentProcess({ command: "no-such-program", args: [], env: process.env }, folder(t), () => {}, resolve),
  );
  assert.match(why, /ENOENT/);
});

test("settings: wrong fields get their default, a damaged file too", (t) => {
  const file = path.join(folder(t), "settings.json");
  const here = path.resolve("a");
  assert.deepEqual(checkSettings({ projects: [here, here, "relative", 3], theme: "pink", lang: "en" }), {
    projects: [here],
    theme: "system",
    lang: "en",
  });
  writeSettings(file, checkSettings({ theme: "dark" }));
  assert.equal(readSettings(file).theme, "dark");
  fs.writeFileSync(file, "{");
  assert.equal(readSettings(file).theme, "system");
});

test("changes: edited, new, deleted and binary files, with names as they are", async (t) => {
  const dir = folder(t);
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...args], { cwd: dir });
  assert.deepEqual(await changesOf(dir), []);
  git("init", "-q");
  fs.writeFileSync(path.join(dir, "a.txt"), "one\ntwo\n");
  fs.writeFileSync(path.join(dir, "gone.txt"), "x\n");
  assert.deepEqual(
    (await changesOf(dir)).map((f) => f.path),
    ["a.txt", "gone.txt"],
    "before the first commit",
  );
  git("add", ".");
  git("commit", "-qm", "init");
  assert.deepEqual(await changesOf(dir), []);
  fs.writeFileSync(path.join(dir, "a.txt"), "one\n2\n+++ b/fake\n");
  fs.writeFileSync(path.join(dir, "新 文件.txt"), "hi\n");
  fs.writeFileSync(path.join(dir, "z.bin"), Buffer.from([0, 1, 2]));
  fs.rmSync(path.join(dir, "gone.txt"));
  assert.deepEqual(
    (await changesOf(dir)).map((f) => [f.path, f.added, f.removed]),
    [
      ["a.txt", 2, 1],
      ["gone.txt", 0, 1],
      ["z.bin", 0, 0],
      ["新 文件.txt", 1, 0],
    ],
  );
});
