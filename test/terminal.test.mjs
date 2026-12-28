import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

// Node's own prompt is the shell here: it is on every machine and reads nothing of the user's.
const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "studio-shell-")));
const app = await openApp({
  agent: path.resolve("test/fake-pure.mjs"),
  settings: { projects: [project], lang: "zh", theme: "light" },
  env: { PURE_STUDIO_SHELL: process.execPath, NODE_REPL_HISTORY: "", NO_COLOR: "1" },
});
after(async () => {
  await app.close();
  clean(project);
});

const shows = (what) =>
  app.until(`"${what}" in the terminal`, async () =>
    (await app.run("document.querySelector('.xterm-rows')?.innerText ?? ''")).includes(what),
  );
const line = async (text) => {
  await app.call("Input.insertText", { text });
  await app.key("Enter");
};
const toggle = () =>
  app.call("Input.dispatchKeyEvent", { type: "keyDown", key: "`", code: "Backquote", windowsVirtualKeyCode: 192, modifiers: 2 });
const typesIn = (selector) =>
  app.until(`the keyboard in ${selector}`, () => app.run(`!!document.activeElement.closest(${JSON.stringify(selector)})`));

test("a terminal runs in the project, keeps its keys, and stays while another tab is in front", async () => {
  await app.see("h1");
  await app.type("wait");
  await app.key("Enter");
  await app.see(".now");
  await toggle();
  await typesIn(".shell");
  await shows(">");
  await line("process.cwd().split(/[\\\\/]/).at(-1) + '!'");
  await shows(`${path.basename(project)}!`);

  // Esc and Ctrl+N are the shell's: the task goes on, and is still the one in front.
  await app.key("Escape");
  await app.key("n", 2);
  await line("6 * 7");
  await shows("42");
  assert.equal(await app.run("!!document.querySelector('.now')"), true);

  await app.tab("文件");
  await app.gone(".shell");
  await app.click(".tab.is-terminal [role=tab]");
  await shows("42");
  await toggle();
  await app.gone(".shell");
  await typesIn("#message");
});

test("what is typed goes to the message, not to a terminal that only came along; opened or clicked, that has the keyboard", async () => {
  // It would take the keyboard in the same moment in which it is put on the page.
  const typed = async (text, all) => {
    await app.see(".shell .xterm");
    await app.call("Input.insertText", { text });
    await app.is("document.querySelector('#message').value", all);
  };
  await app.click("nav .makes");
  await app.see(".where");
  await toggle();
  await typesIn(".shell");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".mine", "which one");
  await typed("for the agent", "for the agent");

  await app.click("nav .row", "wait");
  await app.gone(".shell");
  await app.click("nav .row", "which one");
  await typed(", too", "for the agent, too");
  await app.key(",", 2);
  await app.see(".prefs[open]");
  await app.key("Escape");
  await app.gone(".prefs");
  await typed("!", "for the agent, too!");

  // It is in front already, and a click on its tab still is meant for it.
  await app.click(".tab.is-terminal [role=tab]");
  await typesIn(".shell");
  await app.click(".send");
  await app.see(".mine", "for the agent, too!");
  await typed("next", "next");
  await app.click("nav .row", "wait");
  await app.gone(".shell");
});

test("code and a terminal that is open already take the font that is picked, one that is missing changes nothing", async () => {
  const font = () => app.run("getComputedStyle(document.querySelector('.xterm-rows')).fontFamily");
  await toggle();
  await typesIn(".shell");
  assert.match(await font(), /^"?Geist Mono/);
  await toggle();
  await app.gone(".shell");
  await app.key(",", 2);
  // Every computer that runs this has one of them, with the app's own there are two rows at least.
  await app.click('.setting .pick[aria-label="代码字体"]');
  // The last entry is for one that is typed. It is drawn with the one that the user is at, before that one is taken.
  await app.see(".menu:popover-open .entry");
  const sample = "getComputedStyle(document.querySelector('.sample')).fontFamily.replaceAll('\"', '').split(',')[0]";
  const last = await app.run(
    "(e => (e.focus(), e.textContent.trim()))([...document.querySelectorAll('.menu:popover-open .entry')].at(-2))",
  );
  await app.is(sample, last);
  await app.key("Escape");
  await app.is(sample, "Geist Mono");
  await app.click('.setting .pick[aria-label="代码字体"]');
  await app.see(".menu:popover-open .entry");
  await app.run("[...document.querySelectorAll('.menu:popover-open .entry')].at(-2).click()");
  await app.until("a font", () => app.settings().codeFont);
  const { codeFont } = app.settings();
  // The sample under the choice is drawn with it at once.
  await app.is(sample, codeFont);
  await app.key("Escape");
  await toggle();
  await typesIn(".shell");
  await app.until("the terminal drawn with it", async () => (await font()).replaceAll('"', "").startsWith(codeFont));
  await shows("42");
  await toggle();
  await app.gone(".shell");
});

test("a shell that ended starts again with Enter", async () => {
  await toggle();
  await typesIn(".shell");
  await line(".exit");
  await shows("已结束，按 Enter 重新打开");
  await app.key("Enter");
  await app.until("an empty screen", async () => !(await app.run("document.querySelector('.xterm-rows').innerText")).includes("42"));
  await shows(">");
  await line("'again'.toUpperCase()");
  await shows("AGAIN");
});

test("the overview shows what runs in a terminal, and its stop is a Ctrl+C there", async () => {
  await line("process.stdout.write('\\x1b]0;npm run dev\\x07')");
  const row = ".overview:popover-open .fact";
  await app.click("header .glance");
  await app.see(row, "npm run dev");
  await app.click(`${row} .halts`);
  await shows("press Ctrl+C again");
  // The shell is still there, and the row leads to it.
  await app.click(`${row} button`, "npm run dev");
  await app.gone(row);
  await app.see(".tab[data-on]", "npm run dev");
});
