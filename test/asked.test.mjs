// Which picture a question about a click is about, and when the pointer waits for the answer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Asked } from "../src/main/browser/asked.ts";

const name = (tool) => `mcp__pure_studio__${tool}`;
const shot = (data) => ({ data, width: 100, height: 100, scale: 1, of: "a" });
const line = (event, agent = "agent") => ({ kind: "event", agent, time: 0, event });
const got = (data, agent) => {
  const output = [
    { type: "text", text: "page: http://a.example/" },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
  ];
  return line({ type: "tool_result", id: `got ${data}`, name: name("browser_screenshot"), output, isError: false }, agent);
};
const asks = (id, input, agent) => line({ type: "approval_request", id, name: name("browser_click"), input, permission: "exec" }, agent);
/** A task with a hand that writes down what it is told. */
function setup() {
  const asked = new Asked();
  const told = [];
  const hand = { wait: (at, stays) => told.push(at ? `${at.shot.data} ${at.x} ${at.y}` : stays ? "stays" : "goes") };
  const hear = (...lines) => {
    for (const l of lines) asked.hear("t", l);
    return told.splice(0);
  };
  return { asked, hear, take: (data) => asked.took("t", shot(data), hand), fits: (x, y, data) => asked.fits("t", { x, y }, shot(data)) };
}

test("a yes is for the picture that the agent had, and for no later one", () => {
  const { asked, hear, take, fits } = setup();
  assert.equal(fits(5, 6, "one"), true, "nobody was asked: all clicks are allowed");
  take("one");
  assert.deepEqual(hear(got("one"), asks("1", { x: 5, y: 6 })), ["one 5 6"]);
  // Another agent of the task takes one meanwhile, and the client of both has that one now.
  take("two");
  hear(got("two", "agent/other"), line({ type: "approval", id: "1", allow: true }));
  assert.deepEqual([fits(5, 6, "one"), fits(5, 6, "two"), fits(7, 6, "two")], [true, false, true]);
  hear(asks("2", { x: 5, y: 6 }, "agent/other"));
  assert.equal(fits(5, 6, "two"), true, "the other one was asked about this");
  hear(asks("3", { x: 8, y: 8 }, "agent/third"));
  assert.equal(fits(8, 8, "two"), false, "it was given no picture, so the user saw none");
  asked.over("t", true);
  assert.equal(fits(8, 8, "two"), true);
});

test("the pointer waits while the user is asked: it stays for the click, and goes when there is none", () => {
  const { asked, hear, take } = setup();
  take("one");
  hear(got("one"));
  const at = { x: 5, y: 6 };
  const answer = (allow) => line({ type: "approval", id: "1", allow });
  const result = line({ type: "tool_result", id: "1", name: name("browser_click"), output: "x", isError: false });
  assert.deepEqual(hear(asks("1", at), answer(true), result), ["one 5 6", "stays"]);
  assert.deepEqual(hear(asks("1", at), answer(false), result), ["one 5 6", "goes"]);
  assert.deepEqual(hear(asks("1", { ref: "e1" }), answer(false)), [], "that is no place");
  hear(asks("1", at));
  asked.over("t", false);
  assert.deepEqual(hear(), ["goes"], "the task was stopped");
  assert.deepEqual(hear(asks("1", at)), ["one 5 6"], "the picture is still the last one in the next turn");
});
