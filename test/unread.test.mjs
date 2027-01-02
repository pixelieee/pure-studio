// What the user wrote to a worker that ended before it read it: the worker goes on with it, or the user has it back.
import { test } from "node:test";
import { app, openShared } from "./shared.mjs";

openShared();

const talk = "[...document.querySelectorAll('.talk')].find(e => e.offsetParent)";
const send = async (words) => {
  await app.run("document.querySelector('#message').focus()");
  await app.call("Input.insertText", { text: words });
  await app.key("Enter");
};

test("a worker goes on with what it had not read: that is the user's own message, and waits no more", async () => {
  await app.key("n", 2);
  await app.click(".adds");
  await app.click(".adds + .menu .entry", "Swarm");
  await app.see(".swarm");
  await app.type("swarm it");
  await app.key("Enter");
  await app.see(".ask");
  await app.click(".mates .row", "review");
  await app.see("header", "swarm it/review");
  await send("unread: also the names");
  await app.see(".mine.waiting", "also the names");
  await send("go on with it");
  await app.gone(".mine.waiting");
  await app.is(
    `[...${talk}.querySelectorAll('.mine')].filter(e => e.textContent.includes('also the names')).map(e => e.className).join()`,
    "mine",
  );
  await app.gone(".missed");
});

test("what a worker was stopped before it read is marked there, and told in the task, which does not know of it", async () => {
  await send("unread: and the comments");
  await app.see(".mine.waiting", "and the comments");
  await app.click('.send[aria-label="停止这个 agent"]');
  await app.see(".missed", "它已结束，未读到这条消息");
  await app.gone(".mine.waiting");
  await app.click(".leave");
  await app.see(".unread", "review 已结束，未读到你的消息");
  await app.is("document.querySelector('.unread blockquote').textContent", "unread: and the comments");
  await app.see(".ask");
  await app.click(".ask .once");
  await app.see(".end");
  await app.see(".unread", "and the comments");
});
