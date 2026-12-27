// Whether the changes were tested: read from the commands the agent ran and the files it changed after them. Pure.
import type { Item, Step } from "../talk/thread.ts";

/** `stale`: files changed after the last run. `cut`: it was ended before it could tell. */
export type Tested = "running" | "passed" | "failed" | "cut" | "stale";

/** What may stand before the program: variables, and the runners of package managers. */
const BEFORE =
  /^(?:(?:\w+=\S*|env|npx|bunx|pnpx|(?:pnpm|yarn|npm|bundle)\s+exec|(?:uv|poetry|pdm|pipenv)\s+run|python3?\s+-m|py\s+-m)\s+(?:--\s+)?)+/;
const RUNS: readonly RegExp[] = [
  /^(?:npm|pnpm|yarn|bun)\s+(?:-\S+\s+)*(?:run\s+)?(?:-\S+\s+)*(?:test|t)(?::\S+)?(?=\s|$)/,
  /^node\s+(?:\S+\s+)*?--test(?=\s|=|$)/,
  /^(?:vitest|jest|mocha|ava|pytest|unittest|tox|nox|rspec|phpunit|ctest)(?=\s|$)/,
  /^(?:\S*\/)?(?:cargo|go|dotnet|swift|mix|deno|playwright|rake|rails|flutter|zig\s+build)\s+(?:nextest\s+run|test)(?=\s|$)/,
  /^(?:\.[\\/])?(?:mvn|mvnw|gradle|gradlew)(?:\.\w+)?\s+(?:\S+\s+)*?(?:\S*:)?(?:test|verify|check)(?=\s|$)/,
  /^make\s+(?:\S+\s+)*?(?:test|check)(?=\s|$)/,
];
const FAILED = /\b[1-9]\d*\s+(?:failed|failing|failures?)\b|^(?:ℹ|#) fail [1-9]|^(?:--- )?FAIL(?:ED)?\b|test result: FAILED/im;
const PASSED = /\b[1-9]\d*\s+(?:passed|passing)\b|^(?:ℹ|#) pass [1-9]|^ok\s+\S+|test result: ok|^OK\b/m;

/** Whether a command runs tests, and whether its exit code is theirs: after a pipe it is the one of what comes last. */
export function testIn(command: string): { tells: boolean } | null {
  // Every second piece is what stands between two commands.
  const parts = command.split(/(&&|\|\||[;|\n])/).map((p) => p.trim());
  const at = parts.findIndex((p, i) => i % 2 === 0 && RUNS.some((run) => run.test(p.replace(BEFORE, ""))));
  return at < 0 ? null : { tells: parts.slice(at + 1).every((p, i) => i % 2 === 1 || p === "&&") };
}

function wentOf(step: Step, tells: boolean): Tested | null {
  if (step.state === "running") return "running";
  if (step.refused) return null;
  if (step.state === "stopped" || step.code === null) return "cut";
  if (tells && step.code !== undefined) return step.code === 0 ? "passed" : "failed";
  return FAILED.test(step.output) ? "failed" : PASSED.test(step.output) ? "passed" : null;
}

/** The last tests of a conversation: the step they ran in, its command, and how they went. */
export interface Tests {
  step: string;
  command: string;
  went: Tested;
}

/** Where the project stood when tests were over: a snapshot, and whether nothing has changed since, as last read. */
export interface Stood {
  step: string;
  tree: string;
  same: boolean;
}

/**
 * What may be said of the tests now. How they went counts for the files they ran with: once these are others, by whose
 * hand ever, or when nobody knows, it is not said.
 */
export const stillTrue = (tests: Tests | null, stood: Stood | undefined): Tests | null =>
  tests && (["running", "stale"].includes(tests.went) || (stood?.step === tests.step && stood.same)) ? tests : null;

/** How the last tests of a conversation went; null when none ran or their end can't be told. */
export function testedIn(items: readonly Item[]): Tests | null {
  let changed = false;
  for (const step of items.flatMap((i) => (i.kind === "steps" ? i.steps : [])).reverse()) {
    if (step.change?.length && step.state === "done" && !step.refused) changed = true;
    const test = step.tool === "shell" && testIn(step.what);
    const went = test && wentOf(step, test.tells);
    if (went) return { step: step.id, command: step.what, went: changed && went !== "running" ? "stale" : went };
  }
  return null;
}
