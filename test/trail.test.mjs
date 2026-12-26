import assert from "node:assert/strict";
import { test } from "node:test";
import { follow, step } from "../src/ui/state/trail.ts";

const task = (open) => ({ open, project: "p", settings: null });
const fresh = (project = "p") => ({ open: null, project, settings: null });
const settings = (page) => ({ open: null, project: "p", settings: page });
const walk = (...places) => places.reduce(follow, { past: [], here: fresh(null), next: [] });
const all = () => true;

test("back and forward go the way the user came, and a new way forgets the old one", () => {
  let t = walk(fresh(), task("a"), task("b"));
  t = step(t, "back", all);
  assert.equal(t.here.open, "a");
  assert.equal(step(t, "forward", all).here.open, "b");
  t = step(t, "back", all);
  assert.deepEqual(t.here, fresh());
  assert.equal(step(t, "back", all), null);
  t = follow(t, task("c"));
  assert.equal(step(t, "forward", all), null);
});

test("the pages of the settings are one stop, and so is the new-task page of any project", () => {
  let t = walk(task("a"), settings("general"), settings("keys"), fresh("q"), fresh("r"));
  t = step(t, "back", all);
  assert.equal(t.here.settings, "keys");
  assert.equal(step(t, "back", all).here.open, "a");
  assert.equal(step(t, "forward", all).here.project, "r");
});

test("a task that is gone is stepped over, and what is in front is no step", () => {
  const t = walk(task("a"), task("b"), task("a"));
  assert.deepEqual(step(t, "back", (p) => p.open !== "b").here, fresh(null));
  assert.equal(
    step(t, "back", (p) => p.open === "a"),
    null,
  );
});
