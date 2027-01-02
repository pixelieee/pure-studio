// The style sheet of a page with other values for one kind of its parts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ruleIn, withRule } from "../src/ui/board/properties/rule.ts";

const SHEET = `/* cards */
.card{ padding:8px 12px;border-radius:8px;background-color:#fff }
.list .card { color : red }
@media (width < 500px){ .card{border-radius:0} }
`;

test("only the value changes, in the rule that is for these parts at all times; the rest stays letter by letter", () => {
  assert.equal(withRule(SHEET, ".card", { "border-radius": "20px" }, false), SHEET.replace("border-radius:8px", "border-radius:20px"));
});

test("what the rule does not say yet comes at its end, and a shorthand takes the place of what it says too", () => {
  assert.match(withRule(SHEET, ".card", { "padding-left": "20px" }, false), /padding:8px 12px;[^}]*padding-left:20px/);
  const ground = withRule(SHEET, ".card", { background: "#000000" }, false);
  assert.match(ground, /background:#000000/);
  assert.doesNotMatch(ground, /background-color/);
});

test("a kind without a rule gets one at the end, and more weight where it is asked for", () => {
  const is = withRule(SHEET, ".tag.hot", { color: "#ff0000" }, true);
  assert.ok(is.startsWith(SHEET.trimEnd()));
  assert.match(is, /\.tag\.hot\s*\{\s*color\s*:\s*#ff0000\s*!important/);
  assert.equal(ruleIn(SHEET, ".tag.hot"), false);
  assert.equal(ruleIn(is, ".tag.hot"), true);
  // One that holds only at some widths is not the rule of the kind.
  assert.equal(ruleIn("@media print { .card { color: red } }", ".card"), false);
});

test("what is no CSS is left as it is", () => {
  const broken = ".card { color: red";
  assert.ok(withRule(broken, ".card", { color: "#000000" }, false).startsWith(broken));
});
