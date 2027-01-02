// What the user has of a task that runs: a way to stop it that answers at once, the latest of its steps, and a message
// box that takes a click anywhere.
import assert from "node:assert/strict";
import { test } from "node:test";
import { countRisen, cutAfter } from "../src/ui/talk/steps/finished-steps.ts";
import { beginning } from "../src/ui/talk/turn-parts.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

const press = async ([x, y]) => {
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};
const rows = "[...document.querySelectorAll('.sofar .step')].map((e) => e.textContent)";

test("a stop is seen at once, also while the agent has not stopped yet, and can be said again", async () => {
  await start("wait, late stop");
  // Before the agent has the message a stop takes that back, and there is nothing to wait for.
  await app.see(".now", "npm test");
  await app.click(".send[aria-label=停止]");
  await app.see(".now", "正在停止");
  await app.see(".send[aria-label=正在停止]");
  await app.click(".send[aria-label=正在停止]");
  await app.see(".note", "已停止");
  await app.see(".send[aria-label=发送]");
  // The next one that runs has not been stopped.
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now", "npm test");
  await app.is("document.querySelector('.now').textContent.includes('正在停止')", false);
  await app.click(".send[aria-label=停止]");
  await app.gone(".now");
});

test("the message box takes a click anywhere, and its buttons stay what they are", async () => {
  await start("which");
  await app.see(".end");
  const [gap, edge] = await app.run(`(() => {
    const fill = document.querySelector(".say .fill").getBoundingClientRect();
    const say = document.querySelector(".say").getBoundingClientRect();
    return [[fill.x + fill.width / 2, fill.y + 2], [say.x + say.width / 2, say.bottom - 3]];
  })()`);
  for (const place of [gap, edge]) {
    await app.run("document.activeElement.blur()");
    await press(place);
    await app.is("document.activeElement.id", "message");
  }
});

test("of many steps of a task that runs only the latest are below the plan, the others in one line above it", async () => {
  await start("wait after 11");
  await app.see(".now", "npm test");
  const above = ".came .run > .step";
  // Also while the list is closed.
  await app.see(above, "读取 6 个文件");
  await app.click(".now");
  await app.is(rows, [...[7, 8, 9, 10, 11].map((i) => `读取part${i}.ts`), "运行npm test"]);
  await app.click(above);
  await app.see(".came .run .boxed", "part1.ts");
  await app.is("document.querySelector('.came .run').textContent.includes('part7.ts')", false);
  await app.click(".send[aria-label=停止]");
  await app.gone(".sofar");
  await app.see(above, "11");
});

const steps = (...states) => ({ kind: "steps", id: 1, steps: states.map((state, i) => ({ id: `${i}`, tool: "read", state })) });
const thought = (took) => ({ kind: "thought", id: 2, text: "a", began: 1, took });

test("what is over rises once there are many, and nothing that still goes on or comes after it", () => {
  const done = Array(7).fill("done");
  assert.equal(countRisen([steps(...done)]), 0);
  assert.equal(countRisen([steps(...done), thought(0)]), 2);
  assert.equal(countRisen([steps("done", "running", ...done)]), 1);
  const [above, below] = cutAfter([thought(5), steps("done", "failed", "done")], 2);
  assert.deepEqual([above.length, above[1].steps.length, below.length, below[0].steps[0].state], [2, 1, 1, "failed"]);
});

test("a thought is named by its first line with words in it", () => {
  assert.equal(beginning("}\n\n```js\n## Then **the** tests"), "Then the tests");
  assert.equal(beginning("先看配置\n再改"), "先看配置");
  assert.equal(beginning("}\n);"), "");
});
