// Whether the changes were tested, as the commands of the conversation tell it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { stillTrue, testedIn, testIn } from "../src/ui/review/tested.ts";

const ran = (what, code = 0, more = {}) => ({ tool: "shell", what, code, state: code === 0 ? "done" : "failed", output: "", ...more });
const edit = { tool: "edit", what: "a.ts", state: "done", output: "", change: [{ kind: "add", text: "x" }] };
const went = (...steps) =>
  testedIn([
    { kind: "user", text: "go" },
    { kind: "steps", steps },
    { kind: "text", text: "done" },
  ])?.went ?? null;

test("commands that run tests are known, others are not", () => {
  const yes = [
    "npm test",
    "npm run test:unit -- --watch=false",
    "cd app && pnpm test",
    "CI=1 npx vitest run",
    "node --test test/a.test.mjs",
    "uv run pytest -q",
    "python -m unittest",
    "cargo test --all",
    "go test ./...",
    ".\\gradlew.bat :app:test",
    "make -j4 check",
  ];
  for (const command of yes) assert.ok(testIn(command), command);
  for (const command of [
    "npm install jest",
    "cat test/a.test.mjs",
    "git commit -m 'npm test'",
    "npm run testify",
    "ls test",
    "echo pytest",
  ])
    assert.equal(testIn(command), null, command);
});

test("the last tests count, and only for as long as no file changed after them", () => {
  assert.equal(went(edit), null);
  assert.equal(went(edit, ran("npm test")), "passed");
  assert.equal(went(edit, ran("npm test", 1)), "failed");
  assert.equal(went(ran("npm test", 1), edit), "stale");
  assert.equal(went(ran("npm test"), edit, ran("npm test")), "passed");
  assert.equal(went(ran("npm test"), { ...edit, state: "failed" }), "passed");
  assert.equal(went(edit, ran("npm test", null)), "cut");
  assert.equal(went(edit, ran("npm test", 0, { state: "running" })), "running");
  assert.equal(went(edit, ran("npm test", undefined, { state: "failed", refused: true })), null);
});

test("behind a pipe the exit code is another one's: then the output says how it went, or nothing is said", () => {
  const piped = (output) => went(ran("npm test 2>&1 | tail -20", 0, { output }));
  assert.equal(piped("ℹ pass 12\nℹ fail 0\n"), "passed");
  assert.equal(piped("ℹ pass 12\nℹ fail 2\n"), "failed");
  assert.equal(piped("Tests:  1 failed, 5 passed, 6 total"), "failed");
  assert.equal(piped("5 passed in 0.21s"), "passed");
  assert.equal(piped("something else"), null);
  assert.equal(went(ran("npm test || true", 0, { output: "3 failing" })), "failed");
  assert.equal(went(ran("npm run build && npm test && echo ok")), "passed");
});

test("how they went is said only of the files they ran with", () => {
  const tests = (went) => ({ step: "a", command: "npm test", went });
  const stood = { step: "a", tree: "1", same: true };
  for (const went of ["passed", "failed", "cut"]) {
    assert.equal(stillTrue(tests(went), stood).went, went);
    assert.equal(stillTrue(tests(went), { ...stood, same: false }), null, "changed since");
    assert.equal(stillTrue(tests(went), { ...stood, step: "b" }), null, "known of other tests only");
    assert.equal(stillTrue(tests(went), undefined), null, "from before this window");
  }
  for (const went of ["running", "stale"]) assert.equal(stillTrue(tests(went), undefined).went, went);
  assert.equal(stillTrue(null, stood), null);
});
