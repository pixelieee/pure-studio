import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

test("the word of the new-task page has the shape that it has in the logo", () => {
  const logo = fs.readFileSync("assets/icon.svg", "utf8");
  const shape = / d="([^"]+)"/.exec(/<path fill="url\(#k\)[^>]*>/.exec(logo)[0])[1];
  assert.ok(fs.readFileSync("src/ui/start/word.tsx", "utf8").includes(shape));
});

test("the word gives way to a long message, and goes out where it has no room", async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "word-"));
  const app = await openApp({ agent: path.join(import.meta.dirname, "fake-pure.mjs"), settings: { projects: [project], lang: "zh" } });
  // The room between the word and the box; a word that can't be seen is in nobody's way.
  const room = `(() => {
    const [word, frame] = [".word", ".frame"].map(s => document.querySelector(s).getBoundingClientRect());
    return document.querySelector(".water").style.opacity === "0" ? "out" : frame.top - word.bottom >= 15 && word.top >= document.querySelector(".begin").getBoundingClientRect().top;
  })()`;
  const lines = async (n) => {
    await app.type("");
    await app.key("a", 2);
    await app.call("Input.insertText", { text: Array.from({ length: n }, (_, i) => `line ${i}`).join("\n") });
  };
  try {
    await app.see(".ideas button");
    await app.is(room, true);
    const still = await app.run("document.querySelector('.word').getBoundingClientRect().top");
    await lines(1);
    await app.is("getComputedStyle(document.querySelector('.ideas')).opacity", "0");
    await app.is("document.querySelector('.word').getBoundingClientRect().top", still);
    await lines(8);
    await app.is(room, true);
    await app.call("Emulation.setDeviceMetricsOverride", { width: 860, height: 440, deviceScaleFactor: 1, mobile: false });
    await app.is(room, "out");
    await lines(2);
    await app.is(room, true);
    await app.key("a", 2);
    await app.run("document.execCommand('delete')");
    await app.is("getComputedStyle(document.querySelector('.ideas')).opacity", "1");
  } finally {
    await app.close();
    clean(project);
  }
});
