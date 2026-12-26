import assert from "node:assert/strict";
import { test } from "node:test";
import { Shells, shellEnv, shellsOf } from "../src/main/shells.ts";

test("the shell: the newer PowerShell where there is one, the user's own elsewhere", () => {
  const system = "C:\\Windows\\System32";
  const Path = "C:\\Windows;C:\\Tools\\7;D:\\Git\\cmd";
  assert.deepEqual(
    shellsOf("win32", { Path }, () => false).map((s) => s.file),
    [`${system}\\WindowsPowerShell\\v1.0\\powershell.exe`, `${system}\\cmd.exe`],
  );
  assert.deepEqual(
    shellsOf("win32", { Path }, () => true).map((s) => s.file),
    ["C:\\Windows\\pwsh.exe", `${system}\\WindowsPowerShell\\v1.0\\powershell.exe`, "D:\\Git\\bin\\bash.exe", `${system}\\cmd.exe`],
  );
  assert.equal(shellsOf("win32", { Path }, (f) => f === "C:\\Tools\\7\\pwsh.exe")[0].file, "C:\\Tools\\7\\pwsh.exe");
  assert.deepEqual(shellsOf("darwin", { SHELL: "/bin/zsh" }), [{ id: "/bin/zsh", name: "zsh", file: "/bin/zsh", args: ["-l"] }]);
  assert.equal(shellsOf("linux", {})[0].file, "/bin/sh");
});

test("a shell gets the user's environment without what is only for the app", () => {
  const env = shellEnv({ HOME: "/h", ELECTRON_RUN_AS_NODE: "1", PURE_STUDIO_AGENT: "x", GONE: undefined });
  assert.equal(env.HOME, "/h");
  assert.deepEqual(
    Object.keys(env).filter((k) => /ELECTRON|PURE_|GONE/.test(k)),
    [],
  );
});

/** A shell that does what the test says. */
function fake() {
  const did = [];
  const pty = { onData: (f) => (pty.data = f), onExit: (f) => (pty.exit = f) };
  for (const name of ["write", "resize", "pause", "resume", "kill"]) pty[name] = (...args) => did.push([name, ...args].join(" "));
  const news = [];
  const shells = new Shells(
    (n) => news.push(n),
    () => "",
    {},
    () => pty,
  );
  return { pty, did, news, shells };
}

test("a flood is gathered, and waits until the window has drawn it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { pty, did, news, shells } = fake();
  shells.open("t1", ".", 80, 24);
  pty.data("a");
  pty.data("b");
  assert.deepEqual(news, []);
  t.mock.timers.tick(10);
  assert.deepEqual(news, [{ task: "t1", text: "ab" }]);
  pty.data("x".repeat(250_000));
  t.mock.timers.tick(10);
  assert.deepEqual(did, ["pause"]);
  shells.drawn("t1", 100_000);
  assert.deepEqual(did, ["pause"]);
  shells.drawn("t1", 150_002);
  assert.deepEqual(did, ["pause", "resume"]);
});

test("the last words come before the end, and nothing after it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { pty, did, news, shells } = fake();
  shells.open("t1", ".", 80, 24);
  pty.data("bye");
  pty.exit({ exitCode: 0 });
  assert.deepEqual(news, [
    { task: "t1", text: "bye" },
    { task: "t1", ended: true },
  ]);
  shells.write("t1", "too late");
  shells.open("t1", ".", 80, 24);
  shells.closeAll();
  pty.data("late");
  pty.exit({ exitCode: 1 });
  t.mock.timers.tick(10);
  assert.deepEqual(did, ["kill"]);
  assert.equal(news.length, 3);
});
