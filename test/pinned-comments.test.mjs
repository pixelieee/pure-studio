// Comments on the board in the window: written at a place, sent or kept, answered there, and still there after all that changes.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { clean } from "./clean.mjs";
import { agent, openShared, project, app as shared, start } from "./shared.mjs";
import { openApp } from "./window.mjs";

openShared();
const store = fs.mkdtempSync(path.join(os.tmpdir(), "comments-store-"));
after(() => clean(store));
/** The window that a test is about. */
let app;

const CSS =
  "<style>body{margin:0;padding:20px;background:#fff}.card{padding:16px;margin:0 0 20px}b,span{display:block;height:24px}button{width:200px;height:60px}</style>";
const page = (id, x, name = id) => ({
  id,
  kind: "page",
  x,
  y: 0,
  w: 500,
  h: 400,
  text: `Page ${id}`,
  html: `${CSS}<div class="card"><b>Sort ${name}</b><span>today</span></div><button onclick="this.textContent = 'did it'">Add</button>`,
});
const mouse = (type, x, y) =>
  app.call("Input.dispatchMouseEvent", {
    ...{ type, x, y, clickCount: 1 },
    button: type === "mouseMoved" ? "none" : "left",
    buttons: type === "mousePressed" ? 1 : 0,
  });
const click = async ([x, y]) => {
  await mouse("mouseMoved", x, y);
  await mouse("mousePressed", x, y);
  await mouse("mouseReleased", x, y);
};
const frame = (id) => `document.querySelector('.a-page iframe[title="Page ${id}"]')`;
/** The place of a part of a page in the window: [left, top, right, bottom]. */
const room = (id, part) =>
  app.run(`(() => {
    const [f, k] = [${frame(id)}, ${frame(id)}.getBoundingClientRect().width / 500];
    const [on, e] = [f.getBoundingClientRect(), f.contentDocument.querySelector('${part}').getBoundingClientRect()];
    return [on.x + e.x * k, on.y + e.y * k, on.x + e.right * k, on.y + e.bottom * k];
  })()`);
const middle = async (...of) => {
  const [l, t, r, b] = await room(...of);
  return [(l + r) / 2, (t + b) / 2];
};
/** The tip of a pin, which is at the place that it is about. */
const tip = (n) =>
  app.run(`(({ x, bottom }) => [x, bottom])(document.querySelector('.board > .pin[aria-label="评论 ${n}"]').getBoundingClientRect())`);
const near = ([x, y], [l, t, r, b], what) => assert.ok(x > l - 2 && x < r + 2 && y > t - 2 && y < b + 2, `${what}: ${[x, y, l, t, r, b]}`);
const pins = (n) => app.is("document.querySelectorAll('.board > .pin').length", n);
const write = (text) => app.call("Input.insertText", { text });
const pin = (n) => app.run(`void document.querySelector('.board > .pin[aria-label="评论 ${n}"]').click()`);
const there = (id) => app.until("the page to be there", () => app.run(`!!${frame(id)}?.contentDocument?.querySelector('b')`));
/** Until it is written down. */
const until = (data, words) =>
  app.until("the file", () =>
    fs.globSync("comments/*.json", { cwd: data }).some((file) => fs.readFileSync(path.join(data, file), "utf8").includes(words)),
  );
const ask = async (...calls) => {
  await app.run("void document.querySelector('#message').focus()");
  await app.type(`browse! ${JSON.stringify(calls)}`);
  await app.key("Enter");
};

test("a comment goes to the agent and is answered where it stands; one for the user alone stays on the board", async () => {
  app = shared;
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: [page("one", 0), page("two", 560)] }]])}`);
  await app.see(".end");
  await there("one");
  await app.click(".board-tools [aria-label='评论']");
  await click(await middle("one", "b"));
  await app.is("document.activeElement.closest('.remark') !== null", true);
  await write("larger");
  // A click beside it does not take away what is written.
  const [x, y] = await app.run("(({ x, bottom }) => [x + 30, bottom - 90])(document.querySelector('.board').getBoundingClientRect())");
  await click([x, y]);
  await app.is("document.querySelector('.remark textarea')?.value", "larger");
  await app.run("void document.querySelector('.remark textarea').focus()");
  await app.key("Enter");
  await app.see(".quotes", "larger");
  await app.is("document.activeElement.id", "message");
  near(await tip(1), await room("one", "b"), "at the words");
  // The tool is still in hand. This one is for nobody else.
  await click(await middle("one", "button"));
  await app.click(".remark .switch");
  await write("the wording comes later");
  await app.key("Enter");
  await pins(2);
  await app.is("document.querySelectorAll('.quotes > div').length", 1);
  // What is changed in the message is changed on the board.
  await app.click(".quotes .words");
  await app.run("void document.querySelector('.quotes textarea, .quotes input').select()");
  await write("much larger");
  await app.key("Enter");
  await pin(1);
  await app.see(".comment-card", "much larger");
  await app.see(".comment-card", "随下一条消息发送");
  await ask(["board_read", {}], ["board_comment", { comment: "c1", text: "24px now", done: true }]);
  await app.see(".comment-card", "24px now");
  await app.until("the end", () => app.run("document.querySelectorAll('.end').length === 2"));
  // It went out with what it is about, and nothing of the other one did.
  await app.see(".mine", "much larger");
  await app.is("document.querySelector('.talk, main').textContent.includes('the wording comes later')", false);
  // Done and read, it goes out of sight once it is closed, and comes back from the list.
  await app.run("void [...document.querySelectorAll('.comment-card .about .round')].at(-1).click()");
  await pins(1);
  await app.click(".to-comments");
  await app.click(".comment-list .switch");
  await pins(2);
  await app.click(".comment-list .scroll > button", "much larger");
  await app.see(".comment-card", "24px now");
  await app.click(".comment-card [aria-label='重新打开评论']");
  await app.is(`document.querySelector('.board > .pin[aria-label="评论 1"]').textContent`, "1");
});

test("a pin stays with its element when the page changes, and says so when that is gone", async () => {
  await app.key("Escape");
  const before = await tip(1);
  const more = `<p style="height:80px;margin:0">First</p><div class="card"><b>`;
  await ask(["board_edit", { shapes: [{ id: "one", replace: [{ old: '<div class="card"><b>', new: more }] }] }]);
  await app.until("the page to change", () => app.run(`!!${frame("one")}?.contentDocument?.querySelector('p')`));
  await app.until("the pin to follow", async () => (await tip(1))[1] > before[1] + 10);
  near(await tip(1), await room("one", "b"), "still at the words");
  await ask(["board_edit", { shapes: [{ id: "one", replace: [{ old: "<b>Sort one</b>", new: "" }] }] }]);
  await app.until("its words to go", () => app.run(`${frame("one")}?.contentDocument?.querySelector('b') === null`));
  await pin(1);
  await app.see(".comment-card .lost");
  await app.click(".comment-card [aria-label='删除评论']");
  await pins(1);
  // Its page is taken away: no pin, but it stands in the list, and the page that comes back has it again.
  await ask(["board_edit", { shapes: [], remove: ["one"] }]);
  await pins(0);
  await app.see(".comment-list", "所在图形已移除");
  await app.click(".board-tools [aria-label='撤销']");
  await pins(1);
});

test("one from before the first message goes along with the task, and those of a saved one come back with it", async () => {
  const open = (data) =>
    openApp({ agent, settings: { projects: [project], lang: "zh" }, env: { FAKE_STORE: store }, ...(data && { data }) });
  const comment = async (words) => {
    await app.click(".board-tools [aria-label='评论']");
    await click(
      await app.run(
        "(({ x, y, width, height }) => [x + width / 2, y + height / 2])(document.querySelector('.board').getBoundingClientRect())",
      ),
    );
    await write(words);
    await app.key("Enter");
    await app.see(".quotes", words);
    await pins(1);
  };
  app = await open();
  const { data } = app;
  try {
    await app.click("header .aside");
    await app.tab("白板");
    await comment("begin here");
    await app.type("keep this one");
    await app.key("Enter");
    await app.see(".mine", "begin here");
    await pins(1);
    await pin(1);
    await app.see(".comment-card .said", "begin here");
    await app.is("document.querySelector('.comment-card .said').textContent.includes('发送')", false);
    await app.click(".row", "整理导入顺序");
    await app.see(".mine", "整理导入顺序");
    await app.click("header .aside");
    await app.tab("白板");
    await comment("go on here");
    await until(data, "go on here");
  } finally {
    await app.close(true);
  }
  app = await open(data);
  try {
    await app.click(".row", "整理导入顺序");
    await pins(1);
    await pin(1);
    await app.see(".comment-card .said", "go on here");
    await app.see(".comment-card .said", "未发送");
  } finally {
    await app.close();
  }
});
