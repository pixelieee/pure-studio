// The ring that says how full the context is, in the real window.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");

/** An app with a project of its own; `f` gets it with what the tests here say often. */
async function using(env, f) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
  const pack = path.join(project, "pack");
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh" }, env: { FAKE_PACK: pack, ...env } });
  const start = async (text) => {
    await app.key("n", 2);
    await app.see("h1", "接下来做什么");
    await app.type(text);
    await app.key("Enter");
  };
  const ring = (label) => app.is("document.querySelector('.usage')?.ariaLabel ?? null", label);
  const card = (text) => app.is("document.querySelector('.used:popover-open .figures')?.innerText.replace(/\\s+/g, ' ') ?? null", text);
  const point = async (selector) => {
    const [x, y] = await app.run(
      `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`,
    );
    // As a hand does, from beside it: straight from a button that is off, or from what has gone, React hears of no entering.
    for (const from of [30, 0]) await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x - from, y });
  };
  try {
    await f({ app, start, ring, card, point, pack: () => fs.writeFileSync(pack, ""), unpack: () => fs.rmSync(pack) });
  } finally {
    await app.close();
    clean(project);
  }
}

test("the ring says how full the context is: after each step, for the task in front, and nothing before the first", async () => {
  await using({ FAKE_UNLISTED: "1" }, async ({ app, start, ring, card, point, pack }) => {
    await app.see(".pick", "fake-1");
    await ring(null);
    // The size of the window is asked for when it is not known, and the number is there while the task still runs.
    await start("fill 9 wait");
    await ring("上下文已用 9%");
    await app.see(".send .square");
    await start("fill 57");
    await ring("上下文已用 57%");
    await app.is("document.querySelector('.usage').classList.contains('half')", true);
    await app.click("nav .row", "fill 9 wait");
    await ring("上下文已用 9%");
    await app.click("nav .row", "fill 57");
    await ring("上下文已用 57%");

    // The card opens for the pointer, beside an open menu, and stays while the pointer is on it.
    await app.click(".pick", "fake-1");
    await app.see(".menu:popover-open .entry", "Fake 2");
    await point(".usage");
    await card("上下文 57% 114k / 200k 输入 114k · 缓存 80% · 输出 950");
    await app.see(".menu:popover-open .entry", "Fake 2");
    await app.click(".entry", "Fake 2");
    await app.see(".pick", "fake-2");
    await ring("上下文已用 57%");
    // The pointer left it for the menu.
    await point(".usage");
    await card("上下文 57% 114k / 200k 输入 114k · 缓存 80% · 输出 950");
    // It is asked first: nothing has begun when the user thinks better of it.
    await app.click(".used .entry", "压缩对话");
    await app.see(".sure h2", "压缩这段对话？");
    await app.click(".sure .plain", "取消");
    await app.gone(".sure");
    await ring("上下文已用 57%");
    await point(".usage");
    await app.click(".used .entry", "压缩对话");
    await app.click(".sure .main", "压缩");
    await ring("正在压缩对话");
    await app.is("document.querySelector('.used .entry').disabled", true);
    pack();
    await ring("上下文已用 11%");
    await point(".usage");
    await card("上下文 11% 21k / 200k 输入 114k · 缓存 80% · 输出 950");
    await point(".mine");
    await card(null);
    // The agent goes on naming the last request; the number that was won does not go away with the next state.
    await app.click(".pick", "手动批准");
    await app.click(".entry", "计划模式");
    await app.see(".pick", "计划模式");
    await ring("上下文已用 11%");
    await app.type("fill 20");
    await app.key("Enter");
    await ring("上下文已用 20%");
    await point(".usage");
    await card("上下文 20% 40k / 200k 输入 154k · 缓存 80% · 输出 1.9k");
  });
});

test("the card holds no shortcut, and Esc closes it before it stops the task", async () => {
  await using({}, async ({ app, start, ring, card, point }) => {
    await start("fill 30 wait");
    await ring("上下文已用 30%");
    await point(".usage");
    const text = "上下文 30% 60k / 200k 输入 60k · 缓存 80% · 输出 950";
    await card(text);
    await app.key("Escape");
    await card(null);
    await app.see(".send .square");
    await app.key("Escape");
    await app.see(".note", "已停止");
    await point(".mine");
    await point(".usage");
    await card(text);
    await app.key("n", 2);
    await app.see("h1", "接下来做什么");
    await ring(null);
  });
});

test("the card opens for the keyboard, and an older pure offers no summary", async () => {
  await using({ FAKE_OLD: "1" }, async ({ app, start, ring, card }) => {
    await start("fill 80");
    await ring("上下文已用 80%");
    await app.is("document.querySelector('.usage').classList.contains('high')", true);
    await app.run("document.querySelector('.usage').focus()");
    await app.key("Enter");
    await card("上下文 80% 160k / 200k 输入 160k · 缓存 80% · 输出 950");
    await app.is("document.querySelectorAll('.used .entry').length", 0);
    await app.key("Escape");
    await card(null);
    assert.equal(await app.run("document.activeElement.className"), "round usage high");
  });
});

test("the conversation says that it is being compacted, by itself and on request, and what came of it", async () => {
  await using({}, async ({ app, start, point, pack, unpack }) => {
    await app.see(".pick", "fake-1");
    await start("make room");
    await app.see(".going .now", "正在压缩对话");
    pack();
    await app.see(".packed > .step", "对话已压缩原来 160k tokens");
    await app.see(".prose", "接着做。");
    await app.gone(".going");
    // What the agent goes on with is there to read.
    await app.gone(".packed .unfolded");
    await app.click(".packed > .step");
    await app.see(".packed .prose", "让购物车的合计按优惠后的价格计算");
    await app.see(".packed .quoted-count", "你的 12 条消息逐字保留，更早的 3 条只在摘要中");
    await app.click(".packed > .step");
    await app.gone(".packed .unfolded");

    await start("make room in vain");
    await app.see(".note", "对话未能压缩the summary was empty");

    unpack();
    await start("fill 57");
    await app.gone(".going");
    await app.is("document.querySelector('.usage')?.ariaLabel ?? null", "上下文已用 57%");
    await point(".usage");
    await app.click(".used .entry", "压缩对话");
    await app.click(".sure .main", "压缩");
    await app.see(".column > .now", "正在压缩对话");
    pack();
    await app.see(".packed > .step", "对话已压缩");
    await app.gone(".column > .now");
  });
});

test("a summary that the user asked for can be stopped, by the button and by Esc", async () => {
  await using({}, async ({ app, start, ring, point, pack }) => {
    await start("fill 57");
    await ring("上下文已用 57%");
    for (const stop of [() => app.click(".send[aria-label='停止']"), () => app.key("Escape")]) {
      await point(".usage");
      await app.click(".used .entry", "压缩对话");
      await app.click(".sure .main", "压缩");
      await app.see(".column > .now", "正在压缩对话");
      await point(".mine");
      await app.is("document.querySelector('.used:popover-open')", null);
      await stop();
      await app.gone(".column > .now");
      await ring("上下文已用 57%");
      await app.is("document.querySelector('.send').ariaLabel", "发送");
      await app.is("document.activeElement.id", "message");
      assert.equal(
        await app.run("document.querySelectorAll('.packed, .trouble').length"),
        0,
        "nothing has changed, and that needs no word",
      );
    }
    pack();
    await point(".usage");
    await app.click(".used .entry", "压缩对话");
    await app.click(".sure .main", "压缩");
    await app.see(".packed > .step", "对话已压缩");
  });
});
