// Branches: what is told of them, going to one and making one, in real repositories and in the window.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { branchesOf, pageAt, switchBranch } from "../src/main/project/branches.ts";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "studio-branches-")));
after(() => clean(root));

/** A repository on `main`, with `old` and `feat/new`, whose a.txt is another one. */
function repo() {
  const cwd = fs.mkdtempSync(path.join(root, "r-"));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const write = (text) => fs.writeFileSync(path.join(cwd, "a.txt"), text);
  const commit = (day) =>
    execFileSync("git", ["commit", "-qam", "x", `--date=2026-01-0${day}T00:00:00Z`], {
      cwd,
      env: { ...process.env, GIT_COMMITTER_DATE: `2026-01-0${day}T00:00:00Z` },
    });
  git("init", "-q", "-b", "main");
  fs.appendFileSync(
    path.join(cwd, ".git/config"),
    "[core]\n\tautocrlf = false\n\thooksPath = .git/hooks\n[commit]\n\tgpgsign = false\n[user]\n\tname = t\n\temail = t@example.com\n",
  );
  write("1\n");
  git("add", ".");
  commit(1);
  git("branch", "old");
  git("switch", "-q", "-c", "feat/new");
  write("2\n");
  commit(3);
  git("switch", "-q", "main");
  fs.writeFileSync(path.join(cwd, "b.txt"), "1\n");
  git("add", ".");
  commit(2);
  return { cwd, git, write, now: () => git("rev-parse", "--abbrev-ref", "HEAD") };
}

test("the branches are told, this one and then the one worked on last, and which of them another folder has", async () => {
  const r = repo();
  const other = path.join(root, "other");
  r.git("worktree", "add", "-q", other, "old");
  assert.deepEqual(await branchesOf(r.cwd), {
    branch: "main",
    names: [{ name: "main" }, { name: "feat/new" }, { name: "old", elsewhere: other.replaceAll("\\", "/") }],
  });
  r.git("switch", "-q", "--detach");
  assert.equal((await branchesOf(r.cwd)).loose, true);
  await assert.rejects(branchesOf(root));
});

test("going to a branch takes changes along or leaves all as it is, and a new one begins here", async () => {
  const r = repo();
  r.write("mine\n");
  assert.deepEqual(await switchBranch(r.cwd, "feat/new", false), { kind: "unsaved" });
  assert.equal(r.now(), "main");
  assert.equal(fs.readFileSync(path.join(r.cwd, "a.txt"), "utf8"), "mine\n");
  assert.deepEqual(await switchBranch(r.cwd, "fix/a", true), { kind: "done" });
  assert.equal(r.now(), "fix/a");
  assert.equal(fs.readFileSync(path.join(r.cwd, "a.txt"), "utf8"), "mine\n");
  assert.deepEqual(await switchBranch(r.cwd, "main", true), { kind: "taken" });
  for (const bad of ["a..b", "-", "--orphan", "-c", "a b", "@{-1}", ""])
    assert.deepEqual(await switchBranch(r.cwd, bad, true), { kind: "name" }, bad);
  assert.equal((await switchBranch(r.cwd, "nowhere", false)).kind, "failed");
  assert.equal(r.now(), "fix/a");
  fs.writeFileSync(path.join(r.cwd, ".git/hooks/post-checkout"), "#!/bin/sh\nexit 3\n", { mode: 0o755 });
  assert.deepEqual(await switchBranch(r.cwd, "main", false), { kind: "done" });
});

test("the name that was typed is the one that is taken, and a list from before is read again first", async () => {
  const r = repo();
  r.git("branch", "maintenance");
  r.git("commit", "-q", "--allow-empty", "-m", "x");
  r.git("branch", "domain");
  r.git("switch", "-q", "feat/new");
  const app = await openApp({ agent: path.join(import.meta.dirname, "fake-pure.mjs"), settings: { projects: [r.cwd], lang: "zh" } });
  const names =
    "[...document.querySelectorAll('.menu:popover-open .entry')].map(e => (e.querySelector('.unseen') ?? e).textContent.trim())";
  try {
    await app.see(".branch", "feat/new");
    await app.click(".branch");
    await app.is("document.activeElement.placeholder", "搜索或新建分支");
    await app.call("Input.insertText", { text: "main" });
    await app.is(names, ["main", "maintenance", "domain"]);
    await app.is("document.querySelector('.menu:popover-open .entry.next').textContent.trim()", "main");
    await app.key("Enter");
    await app.see(".branch", "main");
    assert.equal(r.now(), "main");

    // It never touches the edge of a narrow window.
    await app.call("Emulation.setDeviceMetricsOverride", { width: 700, height: 520, deviceScaleFactor: 1, mobile: false });
    await app.click(".branch");
    await app.is("innerWidth - Math.round(document.querySelector('.menu:popover-open').getBoundingClientRect().right) >= 10", true);
    await app.key("Escape");
    await app.gone(".menu:popover-open");
    await app.call("Emulation.clearDeviceMetricsOverride");

    // Made elsewhere while this window was in front all the time.
    r.git("branch", "feat/tax");
    await app.click(".branch");
    await app.is("document.activeElement.placeholder", "搜索或新建分支");
    await app.call("Input.insertText", { text: "tax" });
    await app.see(".menu:popover-open .entry.next", "feat/tax");
    await app.key("Escape");
    await app.gone(".menu:popover-open");

    // In a terminal of the window itself.
    await app.key("`", 2);
    await app.see(".xterm-rows");
    await app.until("a prompt", async () => (await app.run("document.querySelector('.xterm-rows').textContent.trim()")).length > 1);
    await app.click(".xterm-screen");
    await app.call("Input.insertText", { text: "git switch -c from-terminal" });
    await app.key("Enter");
    await app.see(".branch", "from-terminal");
    assert.equal(r.now(), "from-terminal");
  } finally {
    await app.close();
  }
});

test("the branch beside the project opens a list; a click goes there, a name that is new makes one", async () => {
  const r = repo();
  const long = "a-branch-with-a-name-that-no-menu-has-the-room-for-1";
  r.git("branch", long, "old");
  const app = await openApp({ agent: path.join(import.meta.dirname, "fake-pure.mjs"), settings: { projects: [r.cwd], lang: "zh" } });
  try {
    await app.see(".branch", "main");
    await app.click(".branch");
    await app.is(
      "[...document.querySelectorAll('.menu:popover-open .entry')].map(e => (e.querySelector('.unseen') ?? e).textContent.trim())",
      ["main", "feat/new", long, "old"],
    );
    await app.is("document.querySelector('.menu:popover-open [aria-checked=true]').innerText.trim()", "main");
    await app.is("document.activeElement.placeholder", "搜索或新建分支");
    await app.is("(e => e.scrollWidth <= e.clientWidth)(document.querySelector('.menu:popover-open .list'))", true);
    await app.click(".menu:popover-open .entry", "feat/new");
    await app.see(".branch", "feat/new");
    assert.equal(r.now(), "feat/new");

    r.write("mine\n");
    await app.click(".branch");
    await app.is("document.activeElement.placeholder", "搜索或新建分支");
    await app.call("Input.insertText", { text: "main" });
    await app.key("Enter");
    await app.see(".menu:popover-open .hint", "未提交的改动会被覆盖");
    await app.key("a", 2);
    await app.call("Input.insertText", { text: "fix/my list" });
    await app.gone(".menu:popover-open .hint");
    await app.see(".menu:popover-open .entry", "新建分支“fix/my-list”");
    await app.key("Enter");
    await app.see(".branch", "fix/my-list");
    assert.equal(r.now(), "fix/my-list");

    // While a task works here nothing pulls its files away.
    await app.type("wait");
    await app.key("Enter");
    await app.see(".now");
    await app.key("n", 2);
    await app.click(".branch");
    await app.see(".menu:popover-open .hint", "任务运行时不能切换分支");
    await app.is("[...document.querySelectorAll('.menu:popover-open .entry')].filter(e => !e.disabled).map(e => e.innerText.trim())", [
      "fix/my-list",
    ]);
  } finally {
    await app.close();
  }
});

test("the page of a repository is told only for one at GitHub, and without what else its address holds", () => {
  const page = "https://github.com/some/thing";
  for (const from of [
    "https://github.com/some/thing.git",
    "https://me:secret@github.com/some/thing",
    "git@github.com:some/thing.git",
    "ssh://git@github.com/some/thing",
  ])
    assert.equal(pageAt(`${from}\n`), page);
  for (const from of [
    "",
    "https://example.com/some/thing.git",
    "https://github.com.example.com/a/b",
    "C:/work/thing",
    "https://example.com/github.com/a/b",
  ])
    assert.equal(pageAt(from), "");
});
