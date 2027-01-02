import assert from "node:assert/strict";
import { test } from "node:test";
import { folded, parts, passing, toldIn } from "../src/ui/talk/turn-parts.ts";

let id = 0;
const text = (words) => ({ kind: "text", id: ++id, text: words });
const step = (what) => ({ kind: "steps", id: ++id, steps: [{ id: what, tool: "read", what, state: "done", output: "" }] });
const thought = (words) => ({ kind: "thought", id: ++id, text: words, began: 1, took: 1 });
const retry = () => ({ kind: "note", id: ++id, tone: "plain", note: "retry", detail: "" });

/** What stays in sight: words as they are, a line of steps as the list of what is in it. */
const seen = (...items) =>
  folded(parts(items))
    .filter((p) => !p.away)
    .map((p) => p.item?.text ?? p.item?.note ?? p.run.map((i) => i.text ?? i.steps[0].what));

test("only a short line that says what comes next is a passing remark", () => {
  for (const words of ["接着看第 3 个文件", "Now the tests.", "再看 `src/a.ts`。"]) assert.ok(passing(words), words);
  for (const words of [
    "14 笔订单多收了钱，要退吗？",
    "**总价算错了。**",
    "- 第一条",
    "1. 第一条",
    "一段。\n\n又一段。",
    "原因是总价没有乘数量，所以两件商品只按一件算；影响到十四笔已经付款的订单，要由你决定退不退。",
    "x".repeat(81),
  ])
    assert.ok(!passing(words), words);
});

test("one step of the agent's list does not run into the next, also when it says nothing", () => {
  const of = (item, name) => ({ ...item, of: name });
  assert.deepEqual(seen(step("a"), of(step("b"), "one"), of(thought("hm"), "one"), of(step("c"), "two")), [["a"], ["b", "hm"], ["c"]]);
});

test("words stay where they were said, also the short ones, and no line of steps takes them in", () => {
  const turn = [text("先看 a"), step("a"), text("再看 b"), step("b"), text("改好了。")];
  assert.deepEqual(seen(...turn), ["先看 a", ["a"], "再看 b", ["b"], "改好了。"]);
});

test("what is copied is the answer and what is meant for the user, without the remarks on the way", () => {
  assert.equal(
    toldIn([text("先看 a"), step("a"), text("14 笔多收了钱，要退吗？"), step("b"), text("改好了。")]),
    "14 笔多收了钱，要退吗？\n\n改好了。",
  );
  assert.equal(toldIn([text("跑测试"), step("npm test")]), "跑测试");
});

test("what is told to the user stays where it was said, however short the answer after it", () => {
  const cause = "原因找到了：折扣在相加之后才算。\n\n14 笔订单多收了钱，需要你决定要不要退。";
  assert.deepEqual(seen(step("a"), text(cause), step("b"), step("c"), text("测试都过了。")), [["a"], cause, ["b", "c"], "测试都过了。"]);
});

test("the last words stay, though steps came after them or nothing did", () => {
  assert.deepEqual(seen(text("跑测试"), step("npm test")), ["跑测试", ["npm test"]]);
  assert.deepEqual(seen(step("npm test")), [["npm test"]]);
  assert.deepEqual(seen(step("a"), text("好了"), thought("嗯")), [["a"], "好了", ["嗯"]]);
});

test("a new try between steps goes, and one that led to none stays", () => {
  assert.deepEqual(seen(step("a"), retry(), step("b"), text("好了")), [["a", "b"], "好了"]);
  assert.deepEqual(seen(retry(), text("好了")), ["retry", "好了"]);
});

test("the parts keep their numbers when the turn folds, so that the page keeps their place", () => {
  const all = parts([text("先看"), step("a"), text("再看"), step("b"), text("好了")]);
  assert.deepEqual(
    folded(all).map((p) => p.id),
    all.map((p) => p.id),
  );
});
