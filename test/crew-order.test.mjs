// Workers that build on others: what they wait for, and how the window says it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE, follow, halted } from "../src/ui/crew/swarm.ts";
import { app, openShared, start } from "./shared.mjs";

const line = (agent, event, time = 5) => ({ kind: "event", agent, time, event });
const at = (name, type, more) => line(`agent/${name}`, { type, path: `agent/${name}`, ...more });

test("a worker that waits is there before it starts, keeps its place, and is stopped with the task", () => {
  const before = [
    at("store", "subagent_start"),
    at("cli", "subagent_queued", { after: ["store"] }),
    at("docs", "subagent_queued", { after: ["cli"] }),
  ];
  const s = follow(ALONE, before);
  assert.deepEqual(
    s.workers.map((w) => [w.name, w.state, w.began, w.after.join()]),
    [
      ["store", "working", 5, ""],
      ["cli", "queued", 0, "store"],
      ["docs", "queued", 0, "cli"],
    ],
  );
  const task = "Your task builds on the work of 1 other worker. For you.\n\nWorker store has finished.\n\nYour task:\nWrite the CLI.";
  const on = follow(s, [at("cli", "subagent_start", { after: ["store"] }), line("agent/cli", { type: "user", content: task })]);
  assert.deepEqual([on.workers[1].state, on.workers[1].began, on.workers[1].task], ["working", 5, "Write the CLI."]);
  assert.deepEqual(
    halted(on, 9).workers.map((w) => w.state),
    ["stopped", "stopped", "stopped"],
  );
});

openShared();
const cards =
  '[...document.querySelectorAll(".node.card-of")].map(e => e.querySelector(".cut").textContent + ":" + e.querySelector(".now-at").textContent.replace(/^\\d+ 秒$/, "时长")).join("|")';

test("in the window: who waits says for whom, and starts by itself", async () => {
  await start("swarm in turns");
  await app.see(".team .is-waiting", "等待你确认");
  await app.see(".team .is-queued", "等 cli、export 做完");
  await app.click(".team .all .plain", "查看 Swarm");
  await app.is(cards, "store:时长|cli:编辑 cli.js|export:等待你确认|readme:等 cli、export 做完");
  await app.see(".lane.is-queued .part", "说明文档");
  await app.is('document.querySelectorAll(".graph g path").length', 5);
  await app.is('document.querySelector(".node.is-queued").disabled', true);
  await app.click(".ask .main", "允许");
  await app.see(".far", "已完成 4/4");
  await app.is(
    "(() => { const [a, b] = ['.tide', '.glass'].map((c) => document.querySelector(c).getBoundingClientRect()); return a.top <= b.top && a.bottom >= b.bottom; })()",
    true,
  );
  // Beside the lists it is made to fit.
  await app.click(".widen");
  await app.call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 750, deviceScaleFactor: 1, mobile: false });
  try {
    await app.is(
      "(() => { const m = document.querySelector('.map'); return [m.scrollHeight <= m.clientHeight, +getComputedStyle(m.querySelector('.graph')).scale < 1].join(); })()",
      "true,true",
    );
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
  await app.click(".widen");
});

test("once the main agent said its words, the line at the end says that it waits", async () => {
  await app.key("n", 2);
  await start("swarm of one");
  await app.see(".prose", "交给 store 了。");
  await app.see(".now", "等 1 个 agent 做完");
});
