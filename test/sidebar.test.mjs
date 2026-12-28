// The sidebar and the search.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { clean } from "./clean.mjs";
import { agent, app, openShared, project, start } from "./shared.mjs";
import { openApp } from "./window.mjs";

openShared();

test("a new task gets a short name, a second try when there was none, and the user's name stays", async () => {
  await start("please name me soon, whatever else I may say in this long first message");
  await app.see("nav .row", "短名 soon");
  await app.see(".pick.title", "短名 soon");
  await start("please name me later");
  await app.see(".ask");
  await app.click(".ask .once");
  await app.see("nav .row", "短名 later");

  await start("please name me slowly");
  await app.click(".ask .once");
  await app.see(".end");
  await app.click(".pick.title", "please name me slowly");
  await app.click(".menu .entry", "改名");
  await app.see(".name");
  await app.call("Input.insertText", { text: "我起的名" });
  await app.key("Enter");
  await app.see("nav .row", "我起的名");
  await app.see(".pick.title", "我起的名");
});

test("a task can be renamed, archived, found again and brought back", async () => {
  await start("which name");
  await app.see(".end");
  await app.click(".pick.title", "which name");
  await app.click(".menu .entry", "改名");
  await app.see(".name");
  await app.call("Input.insertText", { text: "配置出错时用默认值" });
  await app.key("Enter");
  await app.see("nav .row", "配置出错时用默认值");
  await app.see(".pick.title", "配置出错时用默认值");

  await app.click(".pick.title");
  await app.click(".menu .entry", "归档");
  await app.see("h1", "接下来做什么");
  await app.gone("nav .row", "配置出错时用默认值");
  await app.click(".gone button", "撤销");
  await app.see("nav .row", "配置出错时用默认值");
  assert.deepEqual(app.settings().archived, []);

  await app.run("[...document.querySelectorAll('.line')].find(l => l.textContent.includes('配置出错')).querySelector('.small').click()");
  await app.gone("nav .row", "配置出错时用默认值");
  await app.key("k", 2);
  await app.see(".find input");
  await app.call("Input.insertText", { text: "配置 已归档" });
  await app.see(".hit[aria-selected=true]", "配置出错时用默认值");
  await app.key("Enter");
  await app.gone(".find");
  await app.see(".pick.title", "配置出错时用默认值");
  await app.see("nav .row", "配置出错时用默认值");
  assert.deepEqual(app.settings().archived, []);
});

test("a right click on a task names it, pins it and marks it unread", async () => {
  await start("which menu");
  await app.see(".end");
  // Its menu is whole once the window knows that the agent has saved it.
  await app.until("the task to be saved", () =>
    app.run(
      `[...document.querySelectorAll('.line')].some(l => l.textContent.includes('which menu') && l.querySelector('[aria-label="归档"]'))`,
    ),
  );
  const right = (row) =>
    app.run(
      `[...document.querySelectorAll('.line, .project')].find(l => l.textContent.includes('${row}')).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 300 }))`,
    );
  await right("which menu");
  await app.click(".context .entry", "改名");
  await app.see(".name");
  await app.gone(".context");
  await app.call("Input.insertText", { text: "菜单里改的名" });
  await app.key("Enter");
  await app.see("nav .row", "菜单里改的名");

  await right("菜单里改的名");
  await app.click(".context .entry", "置顶");
  await app.see("nav .group", "置顶");
  await app.until("the pin in the file", () => app.settings().pinned.length === 1);
  await app.is("[...document.querySelectorAll('nav .row')].filter(r => r.textContent.includes('菜单里改的名')).length", 1);
  await right("菜单里改的名");
  await app.click(".context .entry", "取消置顶");
  await app.gone("nav .group", "置顶");

  // Five others were used since.
  await app.gone("nav .row", "整理导入顺序");
  await app.click("nav .faint", "再显示 1 个");
  await right("整理导入顺序");
  await app.see(".context .entry", "归档");
  await app.key("Escape");
  await app.gone(".context");
  await app.see(".pick.title", "菜单里改的名");
  await app.click("nav .faint", "收起");
  await app.gone("nav .row", "整理导入顺序");
  await app.see("nav .faint", "再显示 1 个");
});

test("a click beside the name that is typed ends it, also on what drags the window", async () => {
  const drags = "getComputedStyle(document.querySelector('header')).getPropertyValue('-webkit-app-region')";
  await app.is(drags, "drag");
  await app.click(".pick.title");
  await app.click(".context .entry", "改名");
  await app.see("input.name");
  await app.is(drags, "no-drag");
  await app.call("Input.insertText", { text: "点旁边就好" });
  const { x, y } = await app.run("(({ x, y }) => ({ x: x + 5, y: y + 5 }))(document.querySelector('.crumb').getBoundingClientRect())");
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  await app.gone("input.name");
  await app.see(".pick.title", "点旁边就好");
  await app.is(drags, "drag");
});

test("the tasks stand under their projects, or all in one list by their time", async () => {
  const other = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "side-")), "other");
  fs.mkdirSync(other);
  const own = await openApp({ agent, settings: { projects: [project, other], lang: "zh" } });
  try {
    await own.see("nav .project", "other");
    // The tasks of both are there: from here on nothing moves away from under the pointer.
    await own.is("[...document.querySelectorAll('nav .projects section')].map(s => !!s.querySelector('.line'))", [true, true]);
    for (const place of [1, 2]) {
      await own.click(`nav .projects section:nth-last-of-type(${place}) .project [aria-label=新任务]`);
      await own.type("which twin");
      await own.key("Enter");
      await own.see(".end");
    }
    await own.click("nav .makes");
    await own.click("nav .group [aria-label=整理侧栏]");
    await own.click(".context .entry", "按时间排列");
    await own.gone("nav .project");
    await own.see("nav .group", "最近");
    await own.see("nav .flat .row", "整理导入顺序");
    // Tasks of one title say whose they are.
    await own.is(
      "[...document.querySelectorAll('nav .line')].filter(e => e.textContent.includes('which twin')).map(e => e.querySelector('.whose')?.textContent).sort().join()",
      [path.basename(project), "other"].sort().join(),
    );
    assert.equal(own.settings().sideBy, "time");
    await own.click("nav .group [aria-label=整理侧栏]");
    await own.see(".context [aria-checked=true]", "按时间排列");
    await own.click(".context .entry", "按项目分组");
    await own.see("nav .project", "other");
  } finally {
    await own.close();
    clean(path.dirname(other));
  }
});

test("a task that failed says so in red, and one that was just used says when", async () => {
  await start("fail: no route");
  await app.see("header .title", "fail");
  await start("which is over");
  await app.see(".end");
  const age = (title) => `[...document.querySelectorAll("nav .line")].find(e => e.textContent.includes("${title}"))?.querySelector(".age")`;
  await app.is(`${age("fail")}?.textContent`, "失败");
  await app.is(`getComputedStyle(${age("fail")}).color === getComputedStyle(${age("which is over")}).color`, false);
  // Left by the user and by the pointer, it goes home under its project.
  await app.click("nav .makes");
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 900, y: 300 });
  await app.is(`${age("which is over")}?.textContent`, "刚刚");
  // What failed is still to be dealt with, also when it was looked at.
  await app.is(`${age("fail")}?.textContent`, "失败");
});

test("a list that is longer than the window has its bar beside the rows: none of them gets narrower", async () => {
  const ends = "['nav .strong', 'nav .project', 'nav .line .row'].map(s => document.querySelector(s).getBoundingClientRect().right)";
  const over = "(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight)(document.querySelector('.projects'))";
  await app.is(over, false);
  const [edge, ...rows] = await app.run(ends);
  assert.deepEqual(rows, [edge, edge]);
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 240, deviceScaleFactor: 1, mobile: false });
  await app.is(over, true);
  assert.deepEqual(await app.run(ends), [edge, edge, edge]);
  await app.call("Emulation.clearDeviceMetricsOverride");
});

test("a running task stands above the projects, and goes home when the pointer has left the list", async () => {
  const own = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "dark" } });
  const move = (x, y) => own.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const box = (name) =>
    own.run(`(() => {
      const row = [...document.querySelectorAll(".line")].find(l => l.textContent.includes("${name}"));
      const { x, y, width, height } = row.getBoundingClientRect();
      const title = row.querySelector(".cut").getBoundingClientRect().width;
      return { x: x + width / 2, y: y + height / 2, title, group: row.closest("section").firstChild.textContent };
    })()`);
  const shown = (name) =>
    own.run(`[...[...document.querySelectorAll(".line")].find(l => l.textContent.includes("${name}")).querySelectorAll(".small")]
      .filter(b => getComputedStyle(b).opacity === "1").map(b => b.ariaLabel).join()`);
  try {
    await own.see("nav .row", "整理导入顺序");
    await own.gone("nav .group", "进行中");
    await own.type("wait here");
    await own.key("Enter");
    await own.see(".now");
    await own.see("nav .group", "进行中");
    const running = await box("wait here");
    assert.equal(running.group, "进行中");
    await move(running.x, running.y);
    await own.until("only more on a running task", async () => (await shown("wait here")) === "更多");
    // Stopped by a key: the pointer stays on the row.
    await own.key("Escape");
    await own.see(".note", "已停止");
    await own.until("both buttons at rest", async () => (await shown("wait here")) === "归档,更多");
    assert.equal((await box("wait here")).title, running.title, "the name keeps its width");

    // Another one in front: its row stays under the pointer.
    await own.click("nav .row", "整理导入顺序");
    await own.see(".prose", "整理好了");
    assert.equal((await box("wait here")).y, running.y);
    await own.click(".line .small[aria-label=更多]");
    await own.see(".context .entry", "归档");
    await own.key("Escape");
    await own.gone(".context");
    await move(700, 300);
    await own.gone("nav .group", "进行中");
    assert.notEqual((await box("wait here")).group, "进行中");
  } finally {
    await own.close();
  }
});

test("the search runs commands too, and its keys stay in it", async () => {
  await start("wait for it");
  await app.see(".now");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "快捷" });
  await app.see(".hit", "快捷键");
  await app.key("Escape");
  await app.gone(".find");
  await app.see(".now");
  await app.key("k", 2);
  await app.call("Input.insertText", { text: "快捷" });
  await app.see(".hit[aria-selected=true]", "快捷键");
  await app.key("Enter");
  await app.see("h1", "快捷键");
  await app.key("Escape");
  await app.click(".send");
  await app.gone(".now");
});

test("a row at rest under the pointer shows its whole name and project", async () => {
  // The task has just ended, and another row may take the place of the one under the pointer.
  let step = 0;
  await app.until("the card", async () => {
    const [x, y] = await app.run(
      "(() => { const r = document.querySelector('nav .line').getBoundingClientRect(); return [r.x + 60, r.y + 15]; })()",
    );
    await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + (step++ % 2), y });
    return app.run("!!document.querySelector('.peek:popover-open b')");
  });
  assert.equal(
    await app.run("document.querySelector('.peek b').textContent"),
    await app.run("document.querySelector('nav .line .cut').textContent"),
  );
  // The card keeps no key for itself, and goes with the first one.
  await app.key("k", 2);
  await app.see(".find");
  await app.gone(".peek");
  await app.key("Escape");
  await app.gone(".find");
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 5 });
  await app.gone(".peek");
});
