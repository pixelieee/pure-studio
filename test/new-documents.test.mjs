// A document that the agent wrote stands at the end of its turn, and a click reads it.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { documentsIn } from "../src/ui/talk/after/new-documents.ts";
import { app, openShared, project } from "./shared.mjs";

openShared();

const step = (tool, what, text = "", state = "done") => ({
  tool,
  what,
  state,
  change: text.split("\n").map((t) => ({ kind: "add", line: 0, text: t })),
});
const steps = (...all) => [{ kind: "steps", steps: all }];

test("the documents of a turn: written as a whole, in the project, and each once", () => {
  const items = steps(
    step("write", "C:\\work\\docs\\a.md", "intro\n# First\n"),
    step("write", "src/a.ts", "# no"),
    step("edit", "README.md", "# Words"),
    step("write", "notes.MD", "plain"),
    step("write", "D:\\other\\b.md", "# B"),
    step("write", "c.md", "# C", "failed"),
    step("write", "gone.md", "# G"),
    step("delete", "gone.md"),
    step("write", "docs/a.md", "# Second"),
  );
  assert.deepEqual(documentsIn(items, "C:\\work"), [
    { path: "docs/a.md", title: "Second" },
    { path: "notes.MD", title: "" },
  ]);
});

test("a click on its card reads it", async () => {
  fs.mkdirSync(path.join(project, "docs"), { recursive: true });
  fs.writeFileSync(path.join(project, "docs/plan.md"), "# 发布计划\n\n先构建，再试用。\n");
  await app.see(".row", "整理导入顺序");
  await app.type("write a document");
  await app.key("Enter");
  await app.click(".ask button", "允许");
  await app.see(".wrote-documents button", "发布计划");
  await app.see(".wrote-documents small", "docs/plan.md");
  if (process.env.SHOT) await new Promise((r) => setTimeout(r, 500)).then(() => app.shot(`${process.env.SHOT}card.png`));
  await app.click(".wrote-documents button", "发布计划");
  await app.see(".paper [data-level='1']", "发布计划");
  if (process.env.SHOT) await new Promise((r) => setTimeout(r, 500)).then(() => app.shot(`${process.env.SHOT}read.png`));
});
