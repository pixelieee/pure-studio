// The palette of code: tried on the sample while one looks through them, and used everywhere once it is chosen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared } from "./shared.mjs";

openShared({ settings: { lang: "zh", theme: "light" } });

const word = (of) => `getComputedStyle(document.querySelector("${of} .c-word")).color`;
const near = (name) =>
  app.run(`[...document.querySelectorAll(".menu:popover-open .entry")].find((e) => e.textContent.trim() === "${name}").focus()`);

test("a palette is seen in the sample before it is chosen, and stays once it is", async () => {
  await app.key(",", 2);
  await app.see(".sample .c-word", "const");
  const own = await app.run(word(".sample"));
  await app.click('.setting .pick[aria-label="代码配色"]');
  await app.see(".menu:popover-open .entry", "Solarized");
  await near("GitHub");
  await app.is(word(".sample"), "rgb(201, 33, 45)");
  await near("Pure");
  await app.is(word(".sample"), own);
  await near("黑白");
  await app.key("Escape");
  await app.is(word(".sample"), own);
  await app.click('.setting .pick[aria-label="代码配色"]');
  await app.click(".menu:popover-open .entry", "GitHub");
  await app.until("it is kept", () => app.settings().codeColours === "github");
  await app.is(word(".sample"), "rgb(201, 33, 45)");
  // Trying the app's own over a chosen one shows the app's own.
  await app.click('.setting .pick[aria-label="代码配色"]');
  await near("Pure");
  await app.is(word(".sample"), own);
  await app.key("Escape");
  assert.equal(await app.run("document.documentElement.dataset.code"), "github");
  // One that has no colours has none at night either.
  await app.click('.setting .pick[aria-label="代码配色"]');
  await app.click(".menu:popover-open .entry", "黑白");
  await app.until("it is kept", () => app.settings().codeColours === "mono");
  await app.click(".seg button", "深色");
  await app.is(
    `${word(".sample")} === getComputedStyle(document.querySelector(".sample pre")).color && matchMedia("(prefers-color-scheme: dark)").matches`,
    true,
  );
});
