import assert from "node:assert/strict";
import { test } from "node:test";
import { Shells, shellEnv, shellsOf } from "../src/main/system/shells.ts";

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
  assert.equal(
    shellsOf(
      "linux",
      {},
      () => true,
      () => "",
    )[0].file,
    "/bin/sh",
  );
});

test("on a Mac the user's own shell comes first, then one of each other kind that is there", () => {
  const list = "# the shells\n\n/bin/bash\n/bin/csh\n/bin/dash\n/bin/zsh\n/opt/homebrew/bin/bash\n/opt/homebrew/bin/fish\n/opt/gone/nu\n";
  const shells = shellsOf(
    "darwin",
    { SHELL: "/bin/zsh" },
    (file) => !file.includes("gone"),
    () => list,
  );
  assert.deepEqual(shells[0], { id: "/bin/zsh", name: "zsh", file: "/bin/zsh", args: ["-l"] });
  assert.deepEqual(
    shells.slice(1).map((s) => s.file),
    ["/bin/bash", "/opt/homebrew/bin/fish"],
  );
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
function fake(platform = "win32") {
  const did = [];
  const pty = { onData: (f) => (pty.data = f), onExit: (f) => (pty.exit = f) };
  for (const name of ["write", "resize", "pause", "resume", "kill"]) pty[name] = (...args) => did.push([name, ...args].join(" "));
  pty.process = "-zsh";
  const news = [];
  const shells = new Shells(
    (n) => news.push(n),
    () => "",
    {},
    () => pty,
    platform,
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
  assert.deepEqual(news, [{ shell: "t1", text: "ab" }]);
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
    { shell: "t1", text: "bye" },
    { shell: "t1", ended: "itself" },
  ]);
  shells.write("t1", "too late");
  shells.open("t1", ".", 80, 24);
  shells.closeAll();
  pty.data("late");
  pty.exit({ exitCode: 1 });
  t.mock.timers.tick(10);
  assert.deepEqual(did, ["kill"]);
  assert.deepEqual(news.slice(2), [{ shell: "t1", ended: "closed" }]);
});

test("where the system can tell, the window hears what runs in a shell, when it is another program", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { pty, news, shells } = fake("linux");
  shells.open("t1", ".", 80, 24);
  const write = (text) => {
    pty.data(text);
    t.mock.timers.tick(10);
  };
  write("$ ");
  write("x");
  pty.process = "/usr/bin/vim";
  write("y");
  assert.deepEqual(
    news.map((n) => n.runs),
    ["zsh", undefined, "vim"],
  );
});
