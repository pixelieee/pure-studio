import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

test("the word of the new-task page has the shape that it has in the logo", () => {
  const logo = fs.readFileSync("assets/icon.svg", "utf8");
  const shape = / d="([^"]+)"/.exec(/<path fill="url\(#k\)[^>]*>/.exec(logo)[0])[1];
  assert.ok(fs.readFileSync("src/ui/start/word.tsx", "utf8").includes(shape));
});
