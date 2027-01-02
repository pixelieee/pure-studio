import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { agentLaunch, readerOf } from "../src/main/agent/launch.ts";
import { AgentProcess } from "../src/main/agent/process.ts";
import { changesOf, readChanges, Snapshots } from "../src/main/project/changes.ts";
import { forgetOld } from "../src/main/project/old-snapshots.ts";
import { textMenu } from "../src/main/system/context-menu.ts";
import { checkSettings, readSettings, writeSettings } from "../src/main/system/settings.ts";
import { parseLine } from "../src/shared/protocol.ts";
import { clean } from "./clean.mjs";

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "main-"));
  t.after(() => clean(dir));
  return dir;
};

test("a right click on text offers what the place allows", () => {
  const click = { editable: false, selected: false, picture: false, link: "" };
  assert.deepEqual(textMenu(click), []);
  assert.deepEqual(textMenu({ ...click, picture: true }), ["copyImage"]);
  assert.deepEqual(textMenu({ ...click, selected: true, link: "https://a.b" }), ["copy", "copyLink"]);
  assert.deepEqual(textMenu({ ...click, link: "file:///c:/a" }), []);
  assert.deepEqual(textMenu({ ...click, editable: true }), ["paste", "selectAll"]);
});

test("the agent is told what the window can draw", () => {
  const { args } = agentLaunch("", { PURE_STUDIO_AGENT: fake });
  assert.match(args[args.indexOf("--append-system-prompt") + 1], /mermaid/);
  assert.ok("problem" in agentLaunch("", {}));
});

test("an agent that reads the changes has no other tool, and saves nothing", () => {
  const { args } = readerOf(agentLaunch("", { PURE_STUDIO_AGENT: fake }));
  assert.match(args[0], /^--max-semi-space-size=/, "a switch of Node's own stands before the program");
  assert.deepEqual(args.slice(1), [fake, "--rpc", "--preset", "core", "--tools", "read"]);
});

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

test("flags an older pure refuses are left out from then on, and nothing sent meanwhile is lost", async (t) => {
  const launch = {
    command: process.execPath,
    args: [fake],
    optional: [["--checklist"], ["--mcp-config", "x.json"]],
    env: { ...process.env, FAKE_OLD: "1" },
  };
  const cwd = folder(t);
  const start = () => {
    let p;
    const end = new Promise((resolve) => {
      p = new AgentProcess(launch, cwd, () => {}, resolve);
    });
    return { p, end };
  };
  const first = start();
  assert.equal((await first.p.ask({ type: "state" })).model, "fake-1");
  assert.deepEqual([...launch.refused], ["--checklist", "--mcp-config"]);
  await first.p.stop();
  assert.equal(await first.end, "");
  // Another failure is not taken for that one.
  launch.optional = [["--other"]];
  launch.args = ["no-such-file.mjs"];
  const { end } = start();
  assert.match(await end, /no-such-file/);
  assert.equal(launch.refused.size, 2);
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
  assert.deepEqual(
    checkSettings({ projects: [here, here, "relative", 3], theme: "pink", lang: "en", archived: ["a", 1, "a"], pinned: "a" }),
    {
      projects: [here],
      last: "",
      folded: [],
      sideBy: "project",
      theme: "system",
      lang: "en",
      archived: ["a"],
      pinned: [],
      size: 1,
      codeFont: "",
      codeSize: 12.5,
      codeColours: "",
      nightColours: "",
      keys: {},
      models: [],
      sideWidth: 264,
      sideOpen: true,
      glance: false,
      notify: { waiting: true, over: true },
      mode: "ask",
      browse: true,
      enter: "send",
      meanwhile: "answer",
      unfold: false,
      awake: false,
      stay: true,
      pane: 0,
      shell: "",
      guest: "",
      voice: "",
      hints: { tidy: true, long: true },
      waved: { tidy: 0, long: 0 },
      hinted: [],
    },
  );
  // It was one switch for both kinds.
  assert.deepEqual(checkSettings({ hints: false }).hints, { tidy: false, long: false });
  assert.deepEqual(checkSettings({ hints: { long: false }, waved: { tidy: 1, long: "2" } }).hints, { tidy: true, long: false });
  assert.deepEqual(checkSettings({ waved: { tidy: 1, long: "2" } }).waved, { tidy: 1, long: 0 });
  writeSettings(file, checkSettings({ theme: "dark" }));
  assert.equal(readSettings(file).theme, "dark");
  fs.writeFileSync(file, "{");
  assert.equal(readSettings(file).theme, "system");
});

test("changes: edited, new, deleted and binary files, with names as they are", async (t) => {
  const dir = folder(t);
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...args], { cwd: dir });
  assert.deepEqual(await readChanges(dir), { files: [], bare: true });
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

test("changes that can't be read are not told as none, and new files that are left out are counted", async (t) => {
  const dir = folder(t);
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir });
  git("init", "-q");
  git("commit", "-qm", "first", "--allow-empty");
  const s = new Snapshots(folder(t));
  const tree = await s.take(dir);
  for (let i = 0; i < 203; i++) fs.writeFileSync(path.join(dir, `${i}.txt`), "x\n");
  for (const seen of await Promise.all([readChanges(dir), s.read(dir, tree)])) assert.deepEqual([seen.files.length, seen.more], [200, 3]);
  fs.writeFileSync(path.join(dir, ".git", "index"), "no index at all, but long enough to be one");
  await assert.rejects(readChanges(dir), (e) => /index/.test(e.message));
  await assert.rejects(s.read(dir, tree), (e) => /index/.test(e.message));
});

test("a snapshot tells what changed since, from what was there before, and leaves the repository alone", async (t) => {
  const dir = folder(t);
  const own = folder(t);
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" });
  const put = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  git("init", "-q");
  put("a.txt", "one\n");
  put("gone.txt", "x\n");
  git("add", ".");
  git("commit", "-qm", "first");
  put("a.txt", "one\nmine\n");
  put("mine.txt", "not committed\n");
  const count = () => git("count-objects", "-v") + git("status", "--porcelain");
  const before = count();
  const s = new Snapshots(own);
  const tree = await s.take(dir);
  assert.match(tree, /^[0-9a-f]{40,64}$/);
  assert.deepEqual(await s.since(dir, tree), []);
  assert.equal(count(), before);
  put("a.txt", "one\nmine\ntheirs\n");
  put("new.txt", "a\nb\n");
  put("big.bin", "x".repeat(2 * 1024 * 1024));
  fs.rmSync(path.join(dir, "gone.txt"));
  const files = await s.since(dir, tree);
  assert.deepEqual(
    files.map((f) => [f.path, f.added, f.removed]),
    [
      ["a.txt", 1, 0],
      ["gone.txt", 0, 1],
      ["new.txt", 2, 0],
    ],
  );
  assert.deepEqual(
    fs.readdirSync(own).map((f) => f.split("-")[0]),
    ["about", "objects"],
    "the copies of the index are gone",
  );
  assert.equal(await s.take(folder(t)), "", "no repository, no snapshot");
});

test("a later run knows the snapshots of an earlier one, each with what was left out of it", async (t) => {
  const own = folder(t);
  const made = [folder(t), folder(t)];
  for (const dir of made) {
    execFileSync("git", ["init", "-q"], { cwd: dir });
    fs.writeFileSync(path.join(dir, "a.txt"), "one\n");
  }
  const [one, two] = made;
  fs.writeFileSync(path.join(one, "big.bin"), "x".repeat(2 * 1024 * 1024));
  const early = new Snapshots(own);
  const tree = await early.take(one);
  assert.equal(await early.take(two), tree, "the same but for what is in no snapshot");
  for (const dir of made) fs.writeFileSync(path.join(dir, "big.bin"), "small now\n");
  const late = new Snapshots(own);
  assert.deepEqual(await late.since(one, tree), []);
  assert.deepEqual(
    (await late.since(two, tree)).map((f) => f.path),
    ["big.bin"],
  );
});

test("a snapshot goes after thirty days, but for what a newer one needs", async (t) => {
  const [own, dir] = [folder(t), folder(t)];
  execFileSync("git", ["init", "-q"], { cwd: dir });
  const put = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  put("same.txt", "the same\n");
  put("a.txt", "old\n");
  const s = new Snapshots(own);
  const old = await s.take(dir);
  const then = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
  for (const e of fs.readdirSync(own, { withFileTypes: true, recursive: true }))
    if (e.isFile()) fs.utimesSync(path.join(e.parentPath, e.name), then, then);
  put("a.txt", "new\n");
  const tree = await s.take(dir);
  await forgetOld(own);
  put("same.txt", "another\n");
  const [changed] = await s.since(dir, tree);
  assert.deepEqual([changed.path, changed.diff], ["same.txt", "@@ -1 +1 @@\n-the same\n+another"]);
  await assert.rejects(s.since(dir, old));
});
