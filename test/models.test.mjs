// The model menu: names as people know them, the few that are used at hand, and the rest behind one entry.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { firstOf, readable } from "../src/ui/compose/model-names.ts";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

test("an id is shown as the name of the model, and one that nobody knows stays as it is", () => {
  const names = {
    "volcengine/deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
    "claude-opus-5-6": "Claude Opus 5.6",
    "claude-haiku-4-5-20251001": "Claude Haiku 4.5 2025-10-01",
    "gpt-5.2": "GPT-5.2",
    "gpt-5.2-2026-11-20": "GPT-5.2 2026-11-20",
    "my-own_model-7b": "my-own_model-7b",
    claude: "claude",
  };
  for (const [id, name] of Object.entries(names)) assert.equal(readable(id), name);
});

test("few models are all at hand; of many the used ones, filled up with the newest of the same service", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ provider: i < 20 ? "a" : "b", id: `m${i}`, created: 100 + i }));
  const ids = (list) => list.map((m) => m.id);
  assert.equal(firstOf(many.slice(0, 5), "a/m0", []).length, 5);
  assert.deepEqual(ids(firstOf(many, "a/m3", [])), ["m3", "m17", "m18", "m19"]);
  const used = [{ model: "b/m25" }, { model: "a/m9" }, { model: "a/m3" }, { model: "a/m1" }, { model: "gone/x" }];
  assert.deepEqual(ids(firstOf(many, "a/m3", used)), ["m1", "m3", "m9", "m25"]);
  // A service that does not say when a model came out has no newest ones.
  assert.deepEqual(
    ids(
      firstOf(
        many.map(({ created: _, ...m }) => m),
        "a/m3",
        [],
      ),
    ),
    ["m3"],
  );
});

test("a model from the long list stands in the short one afterwards, as hard thinking as it was", async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-models-"));
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh" }, env: { FAKE_MODELS: "1" } });
  try {
    await app.see(".pick", "fake-1");
    await app.click(".pick", "fake-1");
    await app.see(".menu:popover-open .entry", "更多模型");
    await app.gone(".menu:popover-open .entry", "Claude Opus 5.6");
    await app.click(".entry", "更多模型");
    // The menu stands low in the window; the long list gets the side where there is room.
    await app.is("document.querySelector('.beyond:popover-open').clientHeight > 200", true);
    await app.is("document.activeElement.placeholder", "搜索模型");
    await app.call("Input.insertText", { text: "opus 5.6" });
    await app.is("[...document.querySelectorAll('.beyond .entry')].map((b) => b.innerText.trim()).join()", "Claude Opus 5.6");
    await app.click(".beyond .entry", "Claude Opus 5.6");
    await app.gone(".menu:popover-open");
    await app.see(".pick", "Claude Opus 5.6");
    await app.click(".pick", "Claude Opus 5.6");
    await app.see(".entry[aria-checked=true]", "Claude Opus 5.6");
    await app.run("document.querySelector('.menu:popover-open .entry[aria-checked=true]').focus()");
    await app.key("ArrowRight");
    await app.click(".beyond .entry", "很高");
    await app.see(".pick", "Claude Opus 5.6很高");
    await app.click(".pick", "Claude Opus 5.6");
    await app.click(".entry", "fake-1");
    await app.see(".pick", "fake-1");
    await app.click(".pick", "fake-1");
    // One click takes both back.
    await app.click(".entry", "Claude Opus 5.6");
    await app.see(".pick", "Claude Opus 5.6很高");
    assert.deepEqual(app.settings().models[0], { model: "fake/claude-opus-5-6", effort: "xhigh" });
    // What was used today leads to its page.
    await app.click(".pick", "Claude Opus 5.6");
    await app.click(".entry", "用量");
    await app.see("h1", "用量");
  } finally {
    await app.close();
    clean(project);
  }
});
