// Many workers at once: each place says what matters about them, and none of them says all of it twice.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();
const names = "[...document.querySelectorAll('.mates .row:not(.faint) .cut')].map(e => e.textContent).join()";

test("with many workers the sidebar shows those that wait, failed or work, and the others when asked", async () => {
  await start("dozen it");
  await app.see(".ask");
  await app.is(names, "docs,test-fixes,review,providers,sessions,a-very-long-worker-name");
  await app.click(".mates .faint", "再显示 6 个");
  await app.is(`${names}.split(',').length`, 12);
  await app.click(".mates .faint", "收起");
  await app.is(`${names}.split(',').length`, 6);
});

test("in the conversation many workers fold while the pane shows them", async () => {
  await app.see(".team .all .far", "已完成 5/12");
  await app.is("document.querySelectorAll('.team b').length", 12);
  await app.click("header .changes");
  await app.is("document.querySelectorAll('.node.card-of').length", 12);
  await app.is("document.querySelectorAll('.team b').length", 0);
  await app.click(".team .all");
  await app.is("document.querySelectorAll('.team b').length", 12);
});
