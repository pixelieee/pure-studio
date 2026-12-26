import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { waterOf } from "../scripts/water.mjs";

test("the water of the new-task page at night is the logo's turned dark, and the shape of the word is the logo's", () => {
  const made = waterOf();
  const logo = fs.readFileSync("assets/icon.svg", "utf8");
  for (const part of ["water", "surface"]) {
    assert.match(made[part], /<path fill=/);
    assert.doesNotMatch(made[part], /url\(#k\)/, "without the word");
  }
  const shape = / d="([^"]+)"/.exec(/<path fill="url\(#k\)[^>]*>/.exec(logo)[0])[1];
  assert.ok(fs.readFileSync("src/ui/start/word.tsx", "utf8").includes(shape));
});
