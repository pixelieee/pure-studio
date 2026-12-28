// The palettes of code, by day and at night: tried on a sample while one looks through them, and used once chosen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared } from "./shared.mjs";

openShared({ settings: { lang: "zh", theme: "light" } });

const word = (of) => `getComputedStyle([...document.querySelectorAll("${of} .c-word")].find((e) => e.textContent === "return")).color`;
const near = (name) =>
  app.run(`[...document.querySelectorAll(".menu:popover-open .entry")].find((e) => e.textContent.trim() === "${name}").focus()`);
const menu = (time) => app.click(`.pick[aria-label="代码配色 · ${time}"]`);

test("a palette is seen in the sample before it is chosen, and stays once it is", async () => {
  await app.key(",", 2);
  await app.see(".by-day .c-word", "return");
  const own = await app.run(word(".by-day"));
  await menu("浅色");
  await app.see(".menu:popover-open .entry", "Solarized");
  await near("GitHub");
  await app.is(word(".by-day"), "rgb(201, 33, 45)");
  await near("Pure");
  await app.is(word(".by-day"), own);
  await near("黑白");
  await app.key("Escape");
  await app.is(word(".by-day"), own);
  await menu("浅色");
  await app.click(".menu:popover-open .entry", "GitHub");
  await app.until("it is kept", () => app.settings().codeColours === "github");
  await app.is(word(".by-day"), "rgb(201, 33, 45)");
  assert.equal(await app.run("document.documentElement.dataset.code"), "github");
});

test("the night has a palette of its own, shown by day as it will be", async () => {
  const ground = "getComputedStyle(document.querySelector('.by-night .add')).backgroundColor";
  const [own, line] = [await app.run(word(".by-night")), await app.run(ground)];
  assert.notEqual(own, "rgb(201, 33, 45)", "the day's choice is not the night's");
  await menu("深色");
  await app.click(".menu:popover-open .entry", "One");
  await app.until("it is kept", () => app.settings().nightColours === "one");
  assert.equal(app.settings().codeColours, "github");
  await app.is(word(".by-night"), "rgb(202, 130, 223)");
  await app.click(".seg button", "深色");
  await app.is("document.documentElement.dataset.code", "one-night");
  await app.is(word(".by-night"), "rgb(202, 130, 223)");
  await app.is(ground, line);
  await app.is(word(".by-day"), "rgb(201, 33, 45)");
});

test("the size of code is one choice for all of it", async () => {
  await app.click('.setting .pick[aria-label="代码字号"]');
  await app.click(".menu:popover-open .entry", "15 px");
  await app.until("it is kept", () => app.settings().codeSize === 15);
  await app.is("getComputedStyle(document.querySelector('.sample')).fontSize", "15px");
  await app.is("getComputedStyle(document.querySelector('.sample')).lineHeight", "24px");
});

test("a font that is not in the list is typed; one that is not installed is said to be", async () => {
  const other = async () => {
    await app.click('.setting .pick[aria-label="代码字体"]');
    await app.click(".menu:popover-open .entry", "其他字体…");
    await app.see(".other-font");
  };
  await other();
  await app.call("Input.insertText", { text: "No Such Font 7" });
  await app.key("Enter");
  await app.see(".setting .bad", "没有安装");
  // Esc leaves the field, not the settings.
  await app.key("Escape");
  await app.gone(".other-font");
  await app.see(".prefs[open]");
  assert.equal(app.settings().codeFont ?? "", "");
});
