// What the agent hears of a page that it has made: what it shows once it has run, and what went wrong in it.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { errorOf, seenTold } from "../src/main/board/page-seen.ts";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

test("in words: errors first and each once, the text on one line, a page without an end, and no more than a little", () => {
  const ok = { id: "a", errors: [], text: " Sales\n\n 12 ", stuck: false };
  assert.equal(seenTold([ok]), "a was run. It shows this text: Sales 12");
  assert.equal(seenTold([{ ...ok, text: "\n" }]), "a was run. It shows no text.");
  assert.equal(
    seenTold([
      { ...ok, errors: ["x", "x", "y"] },
      { id: "b", errors: ["z"], text: "", stuck: true },
    ]),
    "a was run. Errors:\n- x\n- y\nIt shows this text: Sales 12\n\nb was run, and could not be looked at within 4 seconds: one of its scripts runs on and on, or leaves the page. Errors:\n- z",
  );
  const many = seenTold([{ ...ok, errors: [..."abcdefg"] }]);
  assert.ok(many.includes("\n- e\n- and 2 more\n"), many);
  assert.ok(seenTold(Array(8).fill({ ...ok, text: "long ".repeat(4000) })).length < 3600);
});

test("an error says its line of the page as it stands there", () => {
  const html = `<script>\n  go(1);\n  ${"x".repeat(500)}\n</script>`;
  assert.equal(errorOf("Uncaught ReferenceError:\n go", 2, html), "Uncaught ReferenceError: go At: go(1);");
  assert.equal(errorOf("no line", 0, html), "no line");
  assert.ok(errorOf("m".repeat(2000), 3, html).length < 480);
});

test("pages are run out of sight when the agent draws them: with their data, without the network, and one that never ends holds up nothing", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "see-"));
  fs.writeFileSync(path.join(dir, "sales.csv"), "area,sum\neast,5\nsouth,7\n");
  const told = path.join(dir, "told.txt");
  const app = await openApp({ agent, env: { FAKE_TOLD: told }, settings: { projects: [dir], lang: "zh" } });
  const page = (id, html) => ({ id, kind: "page", text: id, w: 900, h: 500, html });
  const shapes = [
    page(
      "counts",
      `<h1></h1><script id="s" type="application/json" data-file="sales.csv"></script><script>
const sum = JSON.parse(document.getElementById("s").textContent).reduce((n, r) => n + r.sum, 0);
let is = 0;
const up = setInterval(() => { document.querySelector("h1").textContent = "sum " + ++is; if (is === sum) clearInterval(up); }, 60);
</script>`,
    ),
    page("fails", `<p>before</p><p hidden>secret</p>\n<script>\nmissing.go();\n</script>`),
    page(
      "asks",
      `<p></p><script>fetch("http://127.0.0.1/").catch(() => { document.querySelector("p").textContent = "refused " + innerWidth + " " + innerHeight; })</script>`,
    ),
    page("stuck", "<p>x</p><script>for (;;);</script>"),
    page("closes", "<p>still here</p><script>close(); alert(1); open('about:blank'); location = 'https://example.com/';</script>"),
    page("open", `<div id="a'></div><p class="x">text</p><script>document.body.append("never")</script>`),
    page("sells", `<h1></h1><script>const leads = [1, 2]; document.querySelector("h1").textContent = leads.length + " leads";</script>`),
    page("plain", "<p>as it is</p>"),
  ];
  try {
    await app.type(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
    await app.key("Enter");
    await app.see(".end");
    const heard = fs.readFileSync(told, "utf8").split("\n\n");
    const of = (id) => heard.find((part) => part.startsWith(`${id} was run`));
    assert.equal(of("counts"), "counts was run. It shows this text: sum 12");
    assert.equal(
      of("fails"),
      "fails was run. Errors:\n- Uncaught ReferenceError: missing is not defined At: missing.go();\nIt shows this text: before",
    );
    assert.match(of("asks"), /Content Security Policy[\s\S]*shows this text: refused 900 500$/);
    assert.match(of("stuck"), /could not be looked at/);
    assert.match(of("closes"), /alert[\s\S]*shows this text: still here$/);
    assert.equal(of("sells"), "sells was run. It shows this text: 2 leads");
    // The quote swallows what comes after it, and no script says a word.
    assert.match(
      of("open"),
      /^open was run\. Errors:\n- A quote is not closed, so what follows is no HTML: <div id="a'><\/div><p class=…\nIt shows this text: text/,
    );
    assert.equal(of("plain"), undefined);
    const rest = (n) => `document.querySelectorAll(".a-page iframe")[${n}]?.contentDocument?.querySelector("h1")?.textContent`;
    await app.is(rest(0), "sum 12");
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, maxRetries: 5 });
  }
});
