// What the user has of a task that runs: a way to stop it that answers at once, the latest of its steps, and a message
// box that takes a click anywhere.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beginning } from "../src/ui/talk/parts.ts";
import { app, openShared, start } from "./shared.mjs";

openShared();

const press = async ([x, y]) => {
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};
const rows = "[...document.querySelectorAll('.sofar .step')].map((e) => e.textContent)";

test("a stop is seen at once, also while the agent has not stopped yet, and can be said again", async () => {
  await start("wait, late stop");
  await app.click(".send[aria-label=停止]");
  await app.see(".now", "正在停止");
  await app.see(".send[aria-label=正在停止]");
  await app.click(".send[aria-label=正在停止]");
  await app.see(".note", "已停止");
  await app.see(".send[aria-label=发送]");
  // The next one that runs has not been stopped.
  await app.type("wait");
  await app.key("Enter");
  await app.see(".send[aria-label=停止]");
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

test("of many steps of a task that runs only the latest are there, the others behind one line", async () => {
  await start("wait after 11");
  await app.see(".now", "npm test");
  await app.click(".now");
  const latest = [7, 8, 9, 10, 11].map((i) => `读取part${i}.ts`);
  await app.is(rows, ["前面 6 步", ...latest, "运行npm test"]);
  await app.click(".sofar .step", "前面 6 步");
  await app.until("all of them", async () => (await app.run(rows)).length === 13);
  assert.equal((await app.run(rows))[1], "读取part1.ts");
  await app.click(".sofar .step", "前面 6 步");
  await app.is(rows, ["前面 6 步", ...latest, "运行npm test"]);
  await app.click(".send[aria-label=停止]");
  await app.gone(".sofar");
});

test("a thought is named by its first line with words in it", () => {
  assert.equal(beginning("}\n\n```js\n## Then **the** tests"), "Then the tests");
  assert.equal(beginning("先看配置\n再改"), "先看配置");
  assert.equal(beginning("}\n);"), "");
});
