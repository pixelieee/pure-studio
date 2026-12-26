import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { waterOf } from "../scripts/water.mjs";

test("the water of the new-task page is the logo's, and so is the shape of the word", () => {
  const made = waterOf();
  const logo = fs.readFileSync("assets/icon.svg", "utf8");
  for (const part of ["water", "surface"]) {
    const day = made[part];
    for (const [, colour] of day.matchAll(/stop-color="(#[0-9a-f]{6})"/g)) assert.ok(logo.includes(colour), colour);
    assert.notEqual(made[`${part}-night`], day);
    assert.doesNotMatch(day, /url\(#k\)/, "without the word");
  }
  const shape = / d="([^"]+)"/.exec(/<path fill="url\(#k\)[^>]*>/.exec(logo)[0])[1];
  assert.ok(fs.readFileSync("src/ui/start/word.tsx", "utf8").includes(shape));
});
