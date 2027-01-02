// The settings in the window.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { app, openShared } from "./shared.mjs";

openShared();

test("the language and the look change at once and are kept", async () => {
  await app.click("nav .row", "设置");
  await app.click(".seg button", "English");
  await app.see("h1", "General");
  await app.click(".seg button", "Light");
  assert.equal(
    await app.run(
      "new Promise(r => { const m = matchMedia('(prefers-color-scheme: light)'); if (m.matches) r(true); m.onchange = () => r(m.matches); })",
    ),
    true,
  );
  await app.click(".switch[aria-label='When a task is done']");
  await app.see(".switch[aria-checked=false]");
  const wide = await app.run("innerWidth");
  await app.click(".pick", "Standard");
  await app.click(".menu .entry", "Extra large");
  await app.until("the page drawn larger", async () => Math.abs((await app.run("innerWidth")) - wide / 1.25) < 2);
  await app.key("-", 2);
  await app.see(".pick", "Large");
  assert.deepEqual(
    { ...app.settings(), projects: [] },
    {
      projects: [],
      last: "",
      folded: [],
      sideBy: "project",
      theme: "light",
      lang: "en",
      archived: [],
      pinned: [],
      size: 1.1,
      codeFont: "",
      codeSize: 12.5,
      codeColours: "",
      nightColours: "",
      keys: {},
      models: [],
      sideWidth: 264,
      sideOpen: true,
      glance: false,
      notify: { waiting: true, over: false },
      mode: "ask",
      browse: true,
      enter: "send",
      meanwhile: "answer",
      unfold: false,
      awake: false,
      stay: true,
      pane: 0,
      shell: "",
      guest: "",
      voice: "",
      hints: { tidy: true, long: true },
      waved: { tidy: 0, long: 0 },
      hinted: [],
    },
  );
  await app.key("-", 2);
  await app.is("innerWidth", wide);
});

test("a setting is found by its name, here and with Ctrl+K, and the page leads to it", async () => {
  const seek = async (text) => {
    await app.run("document.querySelector('.seek input').select(); document.querySelector('.seek input').focus()");
    await app.call("Input.insertText", { text });
  };
  await seek("guard");
  await app.gone("nav .row", "Shortcuts");
  await seek("repeated loops");
  await app.see("nav .row", "repeated loops"); // the agent has told its settings
  await app.key("Enter");
  await app.see("h1", "Context");
  await app.see(".setting.sought", "repeated loops");
  await seek("zzz");
  await app.see("nav .nothing");
  await app.key("Escape");
  await app.see("nav .row", "Shortcuts");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "stay awake" });
  await app.see(".hit", "Settings · General");
  await app.key("Enter");
  await app.see(".setting.sought", "Stay awake");
});

test("the name of a page and the button that closes it stay while the page goes on under them", async () => {
  await app.click(".prefs nav .row", "Shortcuts");
  await app.see(".prefs h1", "Shortcuts");
  // What one finds in the middle of a thing, and where that is.
  const at = (sel) =>
    app.run(`(() => {
      const e = document.querySelector("${sel}"), r = e.getBoundingClientRect();
      const found = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { top: Math.round(r.top), seen: e.contains(found) };
    })()`);
  const was = await at(".prefs h1");
  await app.run("document.querySelector('.prefs .page').scrollTop = 300");
  await app.is("document.querySelector('.prefs .page').scrollTop", 300);
  assert.deepEqual(await at(".prefs h1"), { top: was.top, seen: true });
  assert.equal((await at(".prefs > div > .round")).seen, true);
  await app.click(".prefs nav .row", "General");
  await app.see(".prefs h1", "General");
});

test("the message box sends with the key of the user's choice, and a message may wait its turn", async () => {
  await app.click(".seg button", "Ctrl+Enter");
  await app.click(".seg button", "Queue");
  await app.click(".switch[aria-label='Fold the work when it is done']");
  await app.click("nav .row", "Shortcuts");
  await app.see(".setting", "SendCtrlEnter");
  await app.click(".prefs > div > .round");
  await app.click("nav .row", "New task");
  await app.type("wait");
  await app.key("Enter");
  await app.type("for it");
  await app.is("document.querySelector('textarea').value", "wait\nfor it");
  await app.key("Enter", 2);
  await app.see(".mine", "wait");
  await app.see(".now");
  await app.type("which one");
  await app.key("Enter", 2);
  await app.click(".awaits"); // it waits for the end of a task that has none
  await app.see(".prose", "fake-1");
  await app.is("document.querySelectorAll('.at-once').length", 0);
  await app.click("nav .row", "Settings");
  await app.click(".seg button", "Enter");
  await app.click(".seg button", "Answer at once");
  await app.click(".switch[aria-label='Fold the work when it is done']");
  assert.equal(app.settings().enter, "send");
});

test("archived tasks have a page, with the way back", async () => {
  await app.click("nav .row", "Archived");
  await app.see(".none", "No archived tasks");
  await app.click(".prefs > div > .round");
  await app.click("[aria-label=Archive]");
  const name = await app.run("document.querySelector('.gone .cut').textContent.split(' · ')[1]");
  await app.key(",", 2);
  await app.click("nav .row", "Archived");
  await app.see(".setting", name);
  await app.click(".setting button", "Restore");
  await app.see(".none", "No archived tasks");
});

test("what a new task may do is chosen once, and full auto is asked about first", async () => {
  await app.click("nav .row", "Permissions");
  await app.click(".setting .pick", "Ask first");
  await app.click(".menu .entry", "Full auto");
  await app.see(".sure p", "Every new task will start this way;");
  await app.click(".sure button", "Cancel");
  await app.is("document.querySelector('.setting .pick').textContent", "Ask first");
  await app.click(".setting .pick", "Ask first");
  await app.click(".menu .entry", "Plan");
  await app.click(".prefs > div > .round");
  await app.click("nav .row", "New task");
  await app.see(".bar .pick", "Plan");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".mine", "which one");
  await app.see(".bar .pick", "Plan");
  await app.click("nav .row", "Settings");
  await app.click("nav .row", "Permissions");
  await app.click(".setting .pick", "Plan");
  await app.click(".menu .entry", "Ask first");
});

test("what a project wants to run is shown whole before it may", async () => {
  await app.click("nav .row", "MCP servers");
  await app.see(".setting", "26 tools");
  await app.click(".setting button", "Reconnect");
  await app.see(".setting", "1 tool");
  await app.gone(".setting button", "Reconnect");
  await app.click(".pending-row button", "View");
  await app.see(".details", "linear-mcp --read");
  await app.see(".details", "Runs inC:\\work\\shop");
  await app.see(".details", "Connects tomcp.example.com");
  await app.see(".details", "LINEAR_TOKEN=(hidden)");
  await app.see(".details", "All of its tools");
  await app.click(".pending-row button", "Approve");
  await app.see(".setting", "2 tools");
  await app.click("nav .row", "Hooks");
  await app.see(".setting", "scripts/notify.ps1");
  await app.click(".pending-row button", "View");
  await app.see(".details", "scripts/format.mjs");
  await app.click(".pending-row button", "Approve");
  await app.gone(".pending-row");
  await app.click("nav .row", "Skills");
  await app.see(".setting", "release-notes");
  await app.click("nav .row", "Instruction files");
  await app.see(".setting", "Too long");
  await app.is("document.querySelectorAll('.setting').length", 2);
});

test("the agent's own settings are changed through it, and it says when it refuses", async () => {
  await app.click("nav .row", "Context");
  await app.click(".switch[aria-label='Compact the context automatically']");
  await app.see(".switch[aria-checked=false]");
  await app.click("nav .row", "Permissions");
  for (const [name, seen] of [
    ["bad/", ".trouble"],
    ["Makefile", ".setting .mono"],
  ]) {
    await app.click(".setting button", "Add");
    await app.is("document.activeElement.name", "name");
    await app.call("Input.insertText", { text: name });
    await app.key("Enter");
    await app.see(seen);
  }
  await app.click(".setting button", "Remove");
  await app.gone(".setting .mono");
  await app.click("nav .row", "Agents");
  await app.click(".setting .pick", "fake-1 · High");
  await app.click(".menu .entry", "Fake 2");
  await app.see(".setting .pick", "Fake 2");
  await app.click(".setting .pick", "Fake 2");
  await app.click(".menu .entry", "fake-1");
  await app.see(".setting .pick", "fake-1 · High");
});

test("the settings lie over what was in front; Escape, their button and a click beside them close them, a click in them does not", async () => {
  const box = "document.querySelector('.prefs > div').getBoundingClientRect()";
  const press = async (x, y) => {
    for (const type of ["mousePressed", "mouseReleased"])
      await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  const closed = () => app.gone(".prefs");
  await app.click(".prefs nav .row", "Shortcuts");
  await app.see(".setting", "Show or hide the sidebar");
  const [left, top] = await app.run(`[${box}.left, ${box}.top]`);
  await press(left + 250, top + 8);
  await app.see(".prefs h1", "Shortcuts");
  await app.is("document.querySelector('header .heading') !== null", await app.run("document.querySelector('.front .talk') !== null"));
  await press(left / 2, top / 2);
  await closed();
  await app.key(",", 2);
  await app.see(".prefs[open]");
  // What is behind hears no key.
  await app.key("n", 2);
  await app.key("Escape");
  await closed();
  await app.key(",", 2);
  await app.see(".prefs[open]");
  await app.key(",", 2);
  await closed();
});

test("the usage page shows the days, what is pointed at, and the tasks that used the most", async () => {
  await app.click("nav .row", "Settings");
  await app.click("nav .row", "Usage");
  await app.is("document.querySelectorAll('.plot i').length", 30);
  const sum = await app.run("document.querySelector('.spent strong').innerText");
  // Today: 40000 in and 9000 out with one model, 21000 and 2000 with the other.
  const [x, y] = await app.run(
    "(() => { const r = [...document.querySelectorAll('.plot i')].at(-1).getBoundingClientRect(); return [r.x + r.width / 2, r.y + 4]; })()",
  );
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await app.is("document.querySelector('.spent strong').innerText", "72k");
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
  await app.is("document.querySelector('.spent strong').innerText", sum);
  await app.see(".hint", "Older conversations do not say when: their 512k tokens are not counted here.");
  await app.is("[...document.querySelectorAll('.shares .said')].map(e => e.firstChild.data)", ["fake-1", "own-1"]);
  await app.click(".spent .seg button", "7");
  await app.is("document.querySelectorAll('.plot i').length", 7);
  await app.gone(".setting", "任务 8");
  await app.click(".more-rows", "Show 3 more");
  await app.see(".setting", "任务 8");
});

test("a task on the usage page opens; one from outside the projects only after a yes, and none from a folder that is gone", async () => {
  const projects = () => app.settings().projects;
  const [mine] = projects();
  // Nobody is asked for what can't be done.
  await app.click(".goes", "任务 3");
  await app.see(".goes:disabled", "The folder is gone");
  await app.gone(".sure");
  await app.click(".goes", "任务 2");
  await app.see(".sure h2", path.basename(path.dirname(mine)));
  // It takes nothing away, so its button is not red.
  const colour = (of) => app.run(`getComputedStyle(document.querySelector(${JSON.stringify(of)})).backgroundColor`);
  assert.notEqual(
    await colour(".sure .main"),
    await app.run(`(() => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.background = "var(--bad)";
    const red = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return red;
  })()`),
  );
  await app.click(".sure .plain", "Cancel");
  await app.gone(".sure");
  assert.deepEqual(projects(), [mine]);
  await app.click(".goes", "任务 2");
  await app.click(".sure .main", "Add and open");
  await app.see("main .top, main", "整理好了。");
  assert.deepEqual(projects(), [path.dirname(mine), mine]);
});

test("the window can't name a folder: only a conversation that the agent knows", async () => {
  const adopt = (id) =>
    app.run(`window.studio.boot().then(() => window.studio.adoptTask("none", ${JSON.stringify(id)}, 7)).catch((e) => "no")`);
  assert.equal(await adopt("C:\\"), "no");
});
