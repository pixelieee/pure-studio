// The source as folders.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

/** More than this side by side, and nobody finds anything by looking. */
const MOST = 25;

test("no folder of the source has more files directly in it than one can look through", () => {
  const root = path.join(import.meta.dirname, "../src");
  const held = new Map();
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true }))
    if (entry.isFile()) held.set(entry.parentPath, (held.get(entry.parentPath) ?? 0) + 1);
  assert.ok(held.size > 20);
  assert.deepEqual(
    [...held].filter(([, count]) => count > MOST).map(([folder, count]) => `${path.relative(root, folder)}: ${count} files`),
    [],
  );
});
