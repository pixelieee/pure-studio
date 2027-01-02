// The style sheets as files.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

test("a class has its rule in one style sheet only, so that no part of the window dresses another", () => {
  const dir = new URL("../src/ui/css/", import.meta.url);
  const sheets = fs.readdirSync(dir, { recursive: true }).filter((file) => file.endsWith(".css"));
  assert.ok(sheets.length > 40);
  const where = new Map();
  const inside = new Map();
  for (const file of sheets) {
    const text = fs.readFileSync(new URL(file, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    // Not those in a media query, which change what stands elsewhere.
    for (const [, name] of text.matchAll(/^\.([\w-]+)(?: \{|,$)/gm)) where.set(name, new Set(where.get(name)).add(file));
    // Also when it has rules for what is in it only; an `is-…` is a state that several parts have, and says in what.
    for (const [, name] of text.matchAll(/^\.([\w-]+)(?= [>.\w])/gm)) inside.set(name, new Set(inside.get(name)).add(file));
  }
  // Nor does a part's own state have the name of another part, whose rule it would get, wherever in a selector it stands.
  for (const file of sheets)
    for (const [, name] of fs.readFileSync(new URL(file, dir), "utf8").matchAll(/(?<=^(?![\s/@]).*\.[\w-]+)\.([a-z][\w-]*)/gm)) {
      where.get(name)?.add(file);
      if (!name.startsWith("is-") && inside.has(name) && !inside.get(name).has(file)) where.set(name, new Set([...inside.get(name), file]));
    }
  assert.ok(where.size > 50);
  // Meant to be shared: a look that several parts have.
  for (const name of ["bad", "count", "head", "lines", "link", "menu", "mine", "origin", "plain", "svg", "tally"]) where.delete(name);
  assert.deepEqual(
    [...where].filter(([, files]) => files.size > 1).map(([name, files]) => `.${name} in ${[...files].join(", ")}`),
    [],
  );
});
