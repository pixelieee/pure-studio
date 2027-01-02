// Bringing in skills: what is found, what is copied, and how the user chooses.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { Skills } from "../src/main/agent/skills.ts";
import { bodyOf, headOf } from "../src/shared/skill-head.ts";
import { clean } from "./clean.mjs";
import { agent, project } from "./shared.mjs";
import { openApp } from "./window.mjs";

/** A home folder with these files, and where the agent keeps its own. */
function home(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "home-"));
  t.after(() => clean(dir));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return { dir, own: path.join(dir, ".pure/skills") };
}
const skill = (name, description, body = "Do it.") => `---\nname: ${name}\ndescription: ${description}\n---\n${body}\n`;
const none = async () => undefined;

test("the head of a skill: plain, in quotes, and over several lines", () => {
  assert.deepEqual(headOf(skill("notes", '"Say \\"hi\\": always"')), { name: "notes", description: 'Say "hi": always' });
  assert.deepEqual(headOf("---\r\nname: 'it''s'\r\ndescription: >-\r\n  One\r\n  two.\r\nlicense: MIT\r\n---\r\nText"), {
    name: "it's",
    description: "One two.",
  });
  assert.deepEqual(headOf("No head"), { name: "", description: "" });
  assert.equal(bodyOf(skill("a", "b", "# Hello")), "# Hello\n");
});

test("the skills of other agents are found, those chosen are copied whole, and none is written over", async (t) => {
  const { dir, own } = home(t, {
    ".claude/skills/notes/SKILL.md": skill("notes", "Writes notes"),
    ".claude/skills/notes/scripts/run.sh": "echo hi",
    ".claude/skills/notes/.git/config": "x",
    ".claude/skills/group/deep/SKILL.md": skill("deep", "Lies deeper"),
    ".claude/skills/mine/SKILL.md": skill("mine", "Theirs"),
    ".codex/skills/.system/own/SKILL.md": skill("own", "Codex's own"),
    ".pure/skills/mine/SKILL.md": "mine",
  });
  const skills = new Skills(own, dir);
  assert.deepEqual(await skills.sources(), [{ name: "Claude Code", count: 3 }]);
  const found = await skills.find(0, none);
  assert.deepEqual(
    found.map((s) => [s.name, s.description, s.files, s.there]),
    [
      ["deep", "Lies deeper", ["SKILL.md"], false],
      ["mine", "Theirs", ["SKILL.md"], true],
      ["notes", "Writes notes", ["scripts/run.sh", "SKILL.md"], false],
    ],
  );
  assert.equal(await skills.bring([1, 2, 2, 7]), 1);
  assert.deepEqual(fs.readdirSync(own).sort(), ["mine", "notes"]);
  assert.equal(fs.readFileSync(path.join(own, "mine/SKILL.md"), "utf8"), "mine");
  assert.equal(fs.readFileSync(path.join(own, "notes/scripts/run.sh"), "utf8"), "echo hi");
  assert.deepEqual(fs.readdirSync(path.join(own, "notes")).sort(), ["SKILL.md", "scripts"]);
  await assert.rejects(skills.find(5, none), /expected an agent/);
});

test("a folder can be one skill; a link in it is neither shown nor followed", async (t) => {
  const { dir, own } = home(t, { "one/SKILL.md": skill("one", "One"), "secret/key": "secret" });
  // A junction needs no special right on Windows.
  fs.symlinkSync(path.join(dir, "secret"), path.join(dir, "one/link"), "junction");
  const skills = new Skills(own, dir);
  const [one] = await skills.find(undefined, async () => path.join(dir, "one"));
  assert.deepEqual(one.files, ["SKILL.md"]);
  assert.equal(await skills.bring([0]), 1);
  assert.deepEqual(fs.readdirSync(path.join(own, "one")), ["SKILL.md"]);
  assert.equal(await skills.find(undefined, none), null);
});

test("one that is there under another folder's name, and two of the same name, are told", async (t) => {
  const { dir, own } = home(t, {
    ".pure/skills/my-review/SKILL.md": skill("review", "Mine"),
    "all/a/pdf/SKILL.md": skill("pdf", "One"),
    "all/b/pdf/SKILL.md": skill("papers", "Its folder has the name of the other"),
    "all/c/SKILL.md": skill("review", "Theirs"),
  });
  const found = await new Skills(own, dir).in(path.join(dir, "all"));
  assert.deepEqual(
    found.map((s) => [s.name, s.there, s.twin]),
    [
      ["pdf", false, false],
      ["papers", false, true],
      ["review", true, false],
    ],
  );
});

test("in the window: look at what another agent has, open one, and bring it in", async (t) => {
  const { dir, own } = home(t, {
    ".claude/skills/notes/SKILL.md": skill("notes", "Writes notes", "# How\n\nWrite **short** notes."),
    ".claude/skills/notes/run.sh": "echo hi",
    ".claude/skills/other/SKILL.md": skill("other", "Another one, with a long description. ".repeat(12)),
  });
  const app = await openApp({
    agent,
    settings: { projects: [project], lang: "zh" },
    env: { PURE_STUDIO_HOME: dir, PURE_HOME: path.join(dir, ".pure") },
  });
  try {
    await app.key(",", 2);
    await app.click("nav .row", "技能");
    await app.click("h2 button", "添加");
    await app.click(".bring .origin", "Claude Code");
    await app.click(".gift .tells", "notes");
    await app.see(".written strong", "short");
    await app.see(".written li", "run.sh");
    const [right, wide] = await app.run("[document.querySelector('.bring .main').getBoundingClientRect().right, innerWidth]");
    assert.ok(right < wide, "the button is in the window, however long a description is");
    if (process.env.SHOT) await new Promise((r) => setTimeout(r, 500)).then(() => app.shot(process.env.SHOT));
    await app.is("document.querySelector('.bring .main').disabled", true);
    await app.click('.gift input[aria-label="notes"]');
    await app.click(".bring .main", "导入 1 个技能");
    await app.gone(".bring");
    assert.deepEqual(fs.readdirSync(own), ["notes"]);
    await app.click("h2 button", "添加");
    await app.click(".bring .origin", "Claude Code");
    await app.see(".gift.is-off", "已存在");
  } finally {
    await app.close();
  }
});
