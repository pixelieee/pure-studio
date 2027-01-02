// Agents of other makers on a computer: their programs, how they stand, their sign-in. A stand-in, no real one.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { Tasks } from "../src/main/agent/tasks.ts";
import { Kept } from "../src/main/guests/kept.ts";
import { signedIn, versionIn } from "../src/main/makers/ask.ts";
import { cleanEnv, findProgram, here } from "../src/main/makers/find.ts";
import { Makers } from "../src/main/makers/makers.ts";
import { MAKERS } from "../src/main/makers/records.ts";
import { inWindow } from "../src/main/makers/sign-in.ts";
import { clean } from "./clean.mjs";
import { maker } from "./other-makers.mjs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "makers-"));
after(() => clean(home));

test("a program that npm put there is started without the shell", () => {
  const files = {
    "C:\\npm\\opencode.cmd": "",
    "C:\\npm\\node_modules\\opencode-ai\\package.json": '{"bin":{"opencode":"./bin/opencode.exe"}}',
    "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe": "",
    "C:\\npm\\other-agent.cmd": "",
    "C:\\npm\\node_modules\\@someone\\other-agent\\package.json": '{"bin":{"other-agent":"dist/index.js"}}',
    "C:\\npm\\node_modules\\@someone\\other-agent\\dist\\index.js": "",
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
  assert.deepEqual(findProgram({ name: "other-agent", pack: "@someone/other-agent" }, machine), {
    command: "C:\\node\\node.exe",
    args: ["C:\\npm\\node_modules\\@someone\\other-agent\\dist\\index.js"],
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
  assert.doesNotMatch(env.OPENCODE_CONFIG_CONTENT, /allow/);
  // As opencode does it: of all rules the last that fits decides, and one that is there already keeps its place.
  const fits = (sign, name) => new RegExp(`^${sign.replaceAll("*", ".*").replaceAll("?", ".")}$`).test(name);
  const last = (rules, name) => Object.entries(rules).findLast(([sign]) => fits(sign, name))?.[1];
  const wide = { edit: "allow", bash: "allow", task: "allow", webfetch: "allow", server_tool: "allow", "*": "allow" };
  const by = (agent) => ({ ...wide, ...told.agent[agent].permission, ...wide, ...told.mode[agent].permission });
  const all = (agent) => ["edit", "bash", "webfetch", "websearch", "server_tool", "task", "read"].map((name) => last(by(agent), name));
  assert.deepEqual(all("build"), ["ask", "ask", "ask", "ask", "ask", "deny", "allow"]);
  assert.deepEqual(all("plan"), ["deny", "ask", "ask", "ask", "ask", "deny", "allow"]);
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
  const env = {
    ...machine.env,
    SOME_API_KEY: "x",
    PURE_HOME: "y",
    PATH: path.dirname(process.execPath),
    FAKE_ACP_HOME: home,
  };
  delete env.Path;
  const place = { machine: { ...machine, env }, folder: home, version: "1", kept: new Kept(path.join(home, "guests.json")), aside: true };
  return new Makers([maker("fake", "Fake", like, record)], place);
}

test("one that is there tells its version, and signs in by the protocol", async () => {
  const makers = standIn("unsigned");
  assert.deepEqual(makers.list(), [{ id: "fake", name: "Fake", page: "https://example.com/fake", found: true }]);
  assert.deepEqual(await makers.standing("fake"), { version: "1.2.3", signedIn: false });
  await makers.signIn("fake");
  assert.deepEqual(await makers.standing("fake"), { version: "1.2.3", signedIn: true });
  fs.rmSync(path.join(home, "signed"));
});

test("it signs out by its own command, and in again; one that does not says so, but not what it printed", async () => {
  const makers = standIn("unsigned");
  await makers.signIn("fake");
  await makers.signOut("fake");
  assert.equal((await makers.standing("fake")).signedIn, false);
  await makers.signIn("fake");
  assert.equal((await makers.standing("fake")).signedIn, true);
  await assert.rejects(standIn("unsigned stays").signOut("fake"), /^Error: did not sign out \(exit code 3\)$/);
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

test("one that is not there can't be started, nor one that nobody knows", async () => {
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
  assert.throws(
    () =>
      gone.begin(
        "other",
        home,
        () => {},
        () => {},
      ),
    /no such agent/,
  );
});

test("the tools of the app, and so the saved logins, are lent to pure alone", () => {
  const lent = [];
  const begun = [];
  const give = (task) => {
    lent.push(task);
    throw new Error("no process in this test");
  };
  const tasks = new Tasks(
    { command: "none", args: [], env: {} },
    () => {},
    give,
    (id) => {
      begun.push(id);
      return {};
    },
  );
  // What is to read only is never left to an agent that this app can't hold to it.
  assert.throws(() => tasks.start("look", home, true, "opencode"), /only pure/);
  tasks.start("theirs", home, false, "opencode");
  assert.deepEqual([begun, lent], [["opencode"], []]);
  assert.throws(() => tasks.start("own", home, false), /no process/);
  assert.deepEqual(lent, ["own"]);
});
