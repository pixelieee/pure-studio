import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { writeWater } from "../scripts/water.mjs";

test("the water of the new-task page is the logo's, and so is the shape of the word", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "water-"));
  try {
    writeWater(dir);
    const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
    const logo = fs.readFileSync("assets/icon.svg", "utf8");
    for (const part of ["water", "surface"]) {
      const day = read(`${part}.svg`);
      for (const [, colour] of day.matchAll(/stop-color="(#[0-9a-f]{6})"/g)) assert.ok(logo.includes(colour), colour);
      assert.notEqual(read(`${part}-night.svg`), day);
      assert.doesNotMatch(day, /url\(#k\)/, "without the word");
    }
    const shape = / d="([^"]+)"/.exec(/<path fill="url\(#k\)[^>]*>/.exec(logo)[0])[1];
    assert.ok(fs.readFileSync("src/ui/word.tsx", "utf8").includes(shape));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
