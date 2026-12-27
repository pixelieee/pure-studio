// Agents of other makers on a computer: their programs, how they stand, their sign-in. A stand-in, no real one.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { Kept } from "../src/main/acp/kept.ts";
import { signedIn, versionIn } from "../src/main/makers/ask.ts";
import { cleanEnv, findProgram, here } from "../src/main/makers/find.ts";
import { Makers } from "../src/main/makers/makers.ts";
import { MAKERS } from "../src/main/makers/records.ts";
import { inWindow } from "../src/main/makers/sign-in.ts";
import { clean } from "./clean.mjs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "makers-"));
after(() => clean(home));

test("a program that npm put there is started without the shell", () => {
  const files = {
    "C:\\npm\\opencode.cmd": "",
    "C:\\npm\\node_modules\\opencode-ai\\package.json": '{"bin":{"opencode":"./bin/opencode.exe"}}',
    "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe": "",
    "C:\\npm\\codex-acp.cmd": "",
    "C:\\npm\\node_modules\\@agentclientprotocol\\codex-acp\\package.json": '{"bin":{"codex-acp":"dist/index.js"}}',
    "C:\\npm\\node_modules\\@agentclientprotocol\\codex-acp\\dist\\index.js": "",
    "C:\\node\\node.exe": "",
  };
  const machine = {
    platform: "win32",
    env: { Path: ".;C:\\npm;C:\\node" },
    home: "C:\\Users\\me",
    exists: (f) => f in files,
    read: (f) => files[f],
  };
  assert.deepEqual(findProgram({ name: "opencode", pack: "opencode-ai" }, machine), {
    command: "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe",
    args: [],
  });
  assert.deepEqual(findProgram({ name: "codex-acp", pack: "@agentclientprotocol/codex-acp" }, machine), {
    command: "C:\\node\\node.exe",
    args: ["C:\\npm\\node_modules\\@agentclientprotocol\\codex-acp\\dist\\index.js"],
  });
  assert.equal(findProgram({ name: "agy" }, machine), null);
  const mac = { platform: "darwin", env: { PATH: "/usr/bin" }, home: "/Users/me", read: () => "" };
  const own = { ...mac, exists: (f) => f === "/Users/me/.opencode/bin/opencode" };
  assert.equal(findProgram({ name: "opencode" }, own, ["~/.opencode/bin"]).command, "/Users/me/.opencode/bin/opencode");
});

test("no key and nothing of this app goes along", () => {
  assert.deepEqual(
    cleanEnv({ PATH: "/bin", OPENAI_API_KEY: "x", GH_TOKEN: "x", OPENAI_BASE_URL: "x", PURE_HOME: "x", ELECTRON_RUN_AS_NODE: "1" }),
    {
      PATH: "/bin",
    },
  );
});

test("of what a program says only the version and a yes or no is taken", () => {
  assert.equal(versionIn({ code: 0, text: "codex-cli 0.177.1\n" }), "0.177.1");
  assert.equal(versionIn({ code: null, text: "" }), "");
  assert.deepEqual(
    [0, 1, 2, null].map((code) => signedIn({ code, text: "me@example.com" }, { args: [] })),
    [true, false, null, null],
  );
  const { status } = MAKERS.find((m) => m.id === "opencode");
  const counted = (text, code = 0) => signedIn({ code, text }, status);
  assert.deepEqual(
    [counted("|  0 credentials"), counted("|  2 credentials"), counted("something new"), counted("", 1)],
    [false, true, null, null],
  );
});

test("what opencode is told can only make it ask more", () => {
  const { env } = MAKERS.find((m) => m.id === "opencode");
  const told = JSON.parse(env.OPENCODE_CONFIG_CONTENT);
  assert.deepEqual(told.permission, { edit: "ask", bash: "ask" });
  assert.equal(told.agent.plan.permission.edit, "deny");
  assert.doesNotMatch(env.OPENCODE_CONFIG_CONTENT, /allow/);
});

test("every maker has an asking mode, and a page of its own", () => {
  for (const { name, modes, page } of MAKERS) {
    assert.ok(Object.values(modes).includes("ask"), name);
    assert.match(page, /^https:\/\//);
  }
});

test("a window for a sign-in gets the program by its whole path", () => {
  assert.equal(
    inWindow("opencode", { command: "C:\\my tools\\opencode.exe", args: ["auth", "login"] }),
    '/d /s /c "start "opencode" /wait "C:\\my tools\\opencode.exe" auth login"',
  );
});

/** The stand-in as a maker's program: a file of its own on PATH. */
function standIn(like, record = {}) {
  const machine = here();
  const fake = path.join(import.meta.dirname, "fake-acp.mjs");
  const env = {
    ...machine.env,
    SOME_API_KEY: "x",
    PURE_HOME: "y",
    PATH: path.dirname(process.execPath),
    FAKE_ACP: like,
    FAKE_ACP_HOME: home,
  };
  delete env.Path;
  const node = path.basename(process.execPath).replace(/\.exe$/i, "");
  const maker = {
    id: "fake",
    name: "Fake",
    page: "https://example.com/install",
    program: { name: node },
    acp: [fake, "acp"],
    version: [fake, "--version"],
    status: { args: [fake, "status"] },
    signIn: { method: "browser" },
    modes: { default: "ask" },
    ...record,
  };
  const place = { machine: { ...machine, env }, folder: home, version: "1", kept: new Kept(path.join(home, "guests.json")), aside: true };
  return new Makers([maker], place);
}

test("one that is there tells its version, and signs in by the protocol", async () => {
  const makers = standIn("unsigned");
  assert.deepEqual(makers.list(), [{ id: "fake", name: "Fake", page: "https://example.com/install", found: true }]);
  assert.deepEqual(await makers.standing("fake"), { version: "1.2.3", signedIn: false });
  await makers.signIn("fake");
  assert.deepEqual(await makers.standing("fake"), { version: "1.2.3", signedIn: true });
  fs.rmSync(path.join(home, "signed"));
});

test("or by a command of its own", async () => {
  const makers = standIn("unsigned", { signIn: { args: [path.join(import.meta.dirname, "fake-acp.mjs"), "login"] } });
  await makers.signIn("fake");
  assert.equal((await makers.standing("fake")).signedIn, true);
  fs.rmSync(path.join(home, "signed"));
});

test("a way to sign in that is gone is told", async () => {
  await assert.rejects(standIn("unsigned", { signIn: { method: "other" } }).signIn("fake"), /its way to sign in has changed/);
});

test("a task with it starts the maker's program, which gets no keys", async () => {
  const lines = [];
  let ended;
  const over = new Promise((r) => {
    ended = r;
  });
  const done = new Promise((r) => {
    const tell = (l) => {
      lines.push(l);
      if (l.event?.type === "done") r();
    };
    const agent = standIn("", { env: { FAKE_MARK: "x" } }).begin("fake", home, tell, ended);
    agent.send({ type: "prompt", content: "environment" });
    over.agent = agent;
  });
  await done;
  assert.equal(lines.find((l) => l.event?.type === "text").event.delta, "clean");
  await over.agent.stop();
  assert.equal(await over, "");
});

test("one that is not there can't be started, nor one that lacks what speaks for it", async () => {
  const gone = standIn("", { program: { name: "surely-not-there" } });
  assert.equal(gone.list()[0].found, false);
  assert.throws(
    () =>
      gone.begin(
        "fake",
        home,
        () => {},
        () => {},
      ),
    /Fake: not found on this computer/,
  );
  const speaker = { name: "surely-not-there-acp", page: "https://example.com/acp", finds: "FAKE_PATH" };
  const mute = standIn("", { speaker });
  assert.deepEqual(mute.list()[0].lacks, { name: "surely-not-there-acp", page: "https://example.com/acp" });
  assert.throws(
    () =>
      mute.begin(
        "fake",
        home,
        () => {},
        () => {},
      ),
    /surely-not-there-acp: not found/,
  );
  assert.throws(
    () =>
      mute.begin(
        "other",
        home,
        () => {},
        () => {},
      ),
    /no such agent/,
  );
});
