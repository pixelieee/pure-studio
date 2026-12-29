// The shortcuts: what a chord is called, and the page where the user gives them other keys.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { chordOf, partsOf } from "../src/shared/keys.ts";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const press = (key, code, held = {}) => ({ key, code, ctrl: false, meta: false, alt: false, shift: false, ...held });

test("a chord is called by its keys, whatever they type together", () => {
  const ctrl = { ctrl: true };
  assert.equal(chordOf(press("d", "KeyD", { ...ctrl, shift: true }), false), "Ctrl+Shift+D");
  assert.equal(chordOf(press("<", "Comma", { ...ctrl, shift: true }), false), "Ctrl+Shift+,");
  assert.equal(chordOf(press("Process", "KeyK", ctrl), false), "Ctrl+K"); // an input method
  assert.equal(chordOf(press("л", "KeyK", ctrl), false), "Ctrl+K"); // another alphabet
  assert.equal(chordOf(press("=", "Equal", ctrl), false), "Ctrl++");
  assert.equal(chordOf(press("F2", "F2"), false), "F2");
  assert.equal(chordOf(press("Control", "ControlLeft", ctrl), false), "");
  assert.deepEqual(partsOf("Ctrl++"), ["Ctrl", "+"]);
  assert.deepEqual(partsOf("Ctrl+Shift+D"), ["Ctrl", "Shift", "D"]);
  assert.deepEqual(partsOf(""), []);
});

test("on a Mac the command key is the main one, and ⌃ and ⌥ are keys of their own", () => {
  assert.equal(chordOf(press("n", "KeyN", { meta: true }), true), "Ctrl+N");
  assert.equal(chordOf(press("Tab", "Tab", { ctrl: true }), true), "Control+Tab");
  assert.equal(chordOf(press("π", "KeyP", { meta: true, alt: true }), true), "Ctrl+Alt+P");
  assert.notEqual(chordOf(press("n", "KeyN", { ctrl: true }), true), "Ctrl+N");
  assert.notEqual(chordOf(press("n", "KeyN", { meta: true }), false), "Ctrl+N");
});

const opened = async (act, more = {}) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-keys-"));
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh", ...more } });
  try {
    await app.see(".pick", "fake-1");
    await act(app);
  } finally {
    await app.close();
    clean(project);
  }
};
const row = (name) => `[...document.querySelectorAll('.setting')].find((r) => r.textContent.startsWith("${name}"))`;
const caps = (name) => `[...${row(name)}.querySelectorAll('kbd')].map((k) => k.textContent).join('+')`;
const goThere = async (app) => {
  await app.key(",", 2);
  await app.click("nav .row", "快捷键");
  await app.see("h1", "快捷键");
};

test("a shortcut gets other keys by pressing them, and they work at once, also after a new start", () =>
  opened(async (app) => {
    await goThere(app);
    const change = (name) => app.run(`${row(name)}.querySelector('.takes').focus(); ${row(name)}.querySelector('.takes').click()`);
    await change("查看改动");
    await app.see(".takes", "按下新的按键");
    // Keys that would write are not enough, and those of the clipboard are not to be had.
    await app.key("g");
    await app.see(".setting [role=alert]", "一起按");
    await app.key("c", 2);
    await app.see(".setting [role=alert]", "这组按键另有用途");
    await app.key("g", 2);
    await app.is(caps("查看改动"), "Ctrl+G");
    await app.until("saved", () => app.settings().keys.changes === "Ctrl+G");
    // Those of another one are taken only when the user says so; that one then has none.
    await change("改名");
    await app.key("k", 2);
    await app.see(".setting [role=alert]", "Ctrl+K 已用于搜索");
    await app.gone("dialog[open]:not(.prefs)");
    await app.click(".setting .plain", "改用在这里");
    await app.is(caps("改名"), "Ctrl+K");
    await app.see(".setting", "搜索没有快捷键");
    // Esc leaves everything as it was, and does not close the settings.
    await change("归档");
    await app.key("Escape");
    await app.gone(".listens");
    await app.see("h1", "快捷键");
    // One goes back; its first keys are free again only once the other one gives them up.
    await app.run(`${row("搜索")}.querySelector('[aria-label=恢复默认]').click()`);
    await app.see(".setting [role=alert]", "Ctrl+K 已用于改名");
    await app.click(".setting .plain", "改用在这里");
    await app.is(caps("搜索"), "Ctrl+K");
    await app.is(`!!${row("搜索")}.querySelector('[aria-label=恢复默认]')`, false);
    // The tooltip of the button says the new keys, and they work.
    await app.key("Escape");
    await app.gone("h1", "快捷键");
    await app.key("k", 2);
    await app.see("dialog[open]:not(.prefs) input");
    await app.key("Escape");
    await goThere(app);
    await app.click(".over-list .plain", "全部恢复默认");
    await app.click(".sure .main", "全部恢复默认");
    await app.is(caps("查看改动"), "Ctrl+Shift+D");
    await app.gone(".over-list .plain");
  }));

test("the list is searched by name and by keys", () =>
  opened(async (app) => {
    await goThere(app);
    const names = "[...document.querySelectorAll('.setting > :first-child')].map((n) => n.textContent).join()";
    const find = async (text) => {
      await app.run("document.querySelector('.over-list input').select()");
      await app.call("Input.insertText", { text });
    };
    await find("终端");
    await app.is(names, "打开或收起终端,新终端");
    await find("ctrl l");
    await app.is(names, "回到输入框,在网页中输入网址");
    await find("nothing like it");
    await app.see(".hint", "没有结果");
  }));

test("a Mac sees its own signs, and its own keys work", () =>
  opened(async (app) => {
    const { userAgent } = JSON.parse(await app.run("JSON.stringify({ userAgent: navigator.userAgent })"));
    await app.call("Emulation.setUserAgentOverride", { userAgent, platform: "MacIntel" });
    // 4 is the command key.
    await app.key(",", 4);
    await app.click("nav .row", "快捷键");
    await app.is(caps("新任务"), "⌘+N");
    await app.is(caps("置顶"), "⌥+⌘+P");
    await app.is(caps("下一个标签"), "⌃+⇥");
    await app.key("Escape");
    await app.key("k", 2);
    await app.key("k", 4);
    await app.see("dialog[open]:not(.prefs) input");
  }));

test("a shortcut can have several keys: one more is added, each can be taken away, and all of them work", () =>
  opened(async (app) => {
    await goThere(app);
    const click = (name, label) => app.run(`${row(name)}.querySelector('[aria-label=${label}]').click()`);
    await click("搜索", "再加一组快捷键");
    await app.is("document.activeElement.className", "keys takes listens");
    await app.key("g", 2);
    await app.is(caps("搜索"), "Ctrl+K+Ctrl+G");
    await app.until("saved", () => app.settings().keys.search === "Ctrl+K Ctrl+G");
    // Another one takes one of the two, and the other stays.
    await click("改名", "再加一组快捷键");
    await app.key("g", 2);
    await app.see(".setting [role=alert]", "Ctrl+G 已用于搜索");
    await app.click(".setting .plain", "改用在这里");
    await app.is(caps("搜索"), "Ctrl+K");
    await app.is(caps("改名"), "F2+Ctrl+G");
    await app.is(`!!${row("搜索")}.querySelector('[aria-label=恢复默认]')`, false);
    await click("改名", "移除快捷键");
    await app.is(caps("改名"), "Ctrl+G");
    await click("改名", "移除快捷键");
    await app.see(".setting", "改名没有快捷键");
    await click("搜索", "再加一组快捷键");
    await app.key("g", 2);
    await app.is(caps("搜索"), "Ctrl+K+Ctrl+G");
    await app.key("Escape");
    await app.gone("dialog[open]");
    // Each opens the search, and the other one closes it.
    for (const [open, close] of ["kg", "gk"]) {
      await app.key(open, 2);
      await app.see("dialog.find[open] input");
      await app.key(close, 2);
      await app.gone("dialog.find");
    }
  }));
