// A part of the window that cannot be drawn: it says so, and all the rest works on.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

test("one part that fails leaves the rest of the window as it is", async () => {
  await start("choose nonsense");
  await app.see(".foot .fallen", "这里没能显示出来");
  await app.see(".talk", "choose nonsense");
  await app.click(".foot .fallen .words", "详情");
  await app.see(".foot .fallen", "TypeError");
  if (process.env.ZZ_SHOT) await app.shot(process.env.ZZ_SHOT);
  await app.click(".foot .fallen .wrong > button", "重试");
  await app.see(".foot .fallen", "这里没能显示出来");
  // Another task is not touched by it.
  await start("hello");
  await app.gone(".fallen");
  await app.see(".talk", "hello");
});
