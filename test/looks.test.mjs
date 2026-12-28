// Goes through the views of the real window in both themes, as a user would: pointer, menus, dialogs, fields.
// Each is held to rules that a page at rest does not show broken.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");

/** Runs in the page: what is wrong with what can be seen now. */
function faults() {
  const rgba = (s) => {
    const [r, g, b, a = 1] = s.match(/[\d.]+/g).map(Number);
    return [r, g, b, a];
  };
  const over = ([r, g, b, a], under) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  const ground = (e) => (e ? over(rgba(getComputedStyle(e).backgroundColor), ground(e.parentElement)) : [255, 255, 255]);
  const light = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const found = [];
  const top = document.querySelector("dialog[open]") ?? document.body;
  for (const e of top.querySelectorAll("*")) {
    if (e.closest("svg, iframe") || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const s = getComputedStyle(e);
    const name = `${e.tagName.toLowerCase()}.${e.className} "${(e.textContent || e.placeholder || "").slice(0, 24)}"`;
    if (/inset|outset/.test(s.borderStyle) && Number.parseFloat(s.borderTopWidth)) found.push(`${name}: the browser's own frame`);
    if (e.matches("button, input, textarea") && !(e.textContent.trim() || e.ariaLabel || e.title || e.labels?.length))
      found.push(`${name}: no name`);
    const words = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if (!words || e.disabled) continue;
    const under = ground(e);
    const [a, b] = [light(over(rgba(s.color), under)), light(under)].sort((x, y) => y - x);
    const contrast = (a + 0.05) / (b + 0.05);
    if (contrast < 3) found.push(`${name}: contrast ${contrast.toFixed(2)}`);
    if (e.scrollWidth > e.clientWidth + 1 && s.overflowX === "hidden" && s.textOverflow !== "ellipsis") found.push(`${name}: cut off`);
  }
  if (document.documentElement.scrollWidth > innerWidth) found.push("the page scrolls sideways");
  return found;
}

/** How much of a see-through colour there is. */
const strength = (colour) => Number(/, ([\d.]+)\)$/.exec(colour)?.[1] ?? 1);

for (const theme of ["light", "dark"])
  test(`every view looks right in use, ${theme}`, async () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
    const app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme } });
    const wrong = [];
    /** Colours fade from one to the next; only the last one counts. */
    const still = () =>
      app.until("the colours at rest", () =>
        app.run("!document.getAnimations().some(a => a instanceof CSSTransition && a.playState === 'running')"),
      );
    const look = async (view) => {
      await still();
      wrong.push(...(await app.run(`(${faults})()`)).map((f) => `${view}: ${f}`));
    };
    const ground = (selector, text) =>
      app.run(
        `getComputedStyle([...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)}))).backgroundColor`,
      );
    /** The pointer on a row: it answers, and does not pass for the row one is in. */
    const point = async (selector, text, current) => {
      const [x, y] = await app.run(`(() => {
        const r = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)})).getBoundingClientRect();
        return [r.x + r.width / 3, r.y + r.height / 2];
      })()`);
      await still();
      const rest = await ground(selector, text);
      await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await app.until(`"${text}" answers the pointer`, async () => (await ground(selector, text)) !== rest);
      await still();
      if (current) {
        const [here, chosen] = [strength(await ground(selector, text)), strength(await ground(...current))];
        assert.ok(here <= chosen * 0.6, `"${text}" under the pointer looks chosen: ${here} beside ${chosen}`);
      }
      await look(`pointer on ${text}`);
      await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 5 });
    };
    try {
      await app.see(".pick", "fake-1");
      await look("new task");
      await point("nav .row", "设置");

      await app.key("k", 2);
      await app.see(".find .hit", "深色");
      await look("search");
      await app.key("Escape");
      await app.gone(".find");

      for (const pick of ["fake-1", "手动批准"]) {
        await app.click(".pick", pick);
        await app.see(".menu:popover-open");
        await look(`menu of ${pick}`);
        await app.key("Escape");
        await app.gone(".menu:popover-open");
      }

      await app.type("write");
      await app.key("Enter");
      await app.see(".ask");
      await look("a question");
      await point("nav .row", "整理导入顺序", ["nav .row", "write"]);
      await point("nav .row", "新任务"); // A button, not a row that can be the open one.
      await app.click(".ask .no");
      await app.see(".ask input:focus");
      await look("no, and what to do instead");
      await app.key("Escape");
      await app.click(".ask .other-yes");
      await app.see(".menu:popover-open");
      await look("more ways to say yes");
      await app.click(".ask .once");
      await app.gone(".ask");
      await look("a task");
      await app.run(
        "document.querySelector('.line').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 300 }))",
      );
      await app.click(".menu .entry", "改名");
      await app.see(".name");
      await look("a new name");
      await app.key("Escape");
      await app.gone(".name");

      await app.click("nav .row", "设置");
      await app.see("nav .row.icons", "模型服务");
      await app.gone("nav .row.icons", "记忆"); // the agent has said what it has
      const pages = await app.run("[...document.querySelectorAll('nav .row.icons')].map(e => e.textContent)");
      assert.ok(pages.length > 1);
      for (const page of pages) {
        await app.click("nav .row.icons", page);
        await app.see("nav .row[aria-current=true]", page);
        await look(`settings, ${page}`);
      }
      await point("nav .row.icons", pages[0], ["nav .row.icons", pages.at(-1)]);
      await app.click("nav .row.icons", "模型服务");
      await app.see(".service");
      await app.run("[...document.querySelectorAll('.service .plain')].at(-1).click()");
      await app.see("input[name=baseURL]");
      await look("a service of one's own");
      assert.deepEqual([...new Set(wrong)], []);
    } finally {
      await app.close();
      clean(project);
    }
  });
