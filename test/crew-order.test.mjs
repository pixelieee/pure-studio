// Workers that build on others: where they stand, and what they wait for.
import assert from "node:assert/strict";
import { test } from "node:test";
import { order, stepsOf } from "../src/ui/crew/order.ts";
import { CARD } from "../src/ui/crew/place.ts";
import { ALONE, follow, halted } from "../src/ui/crew/swarm.ts";
import { app, openShared, start } from "./shared.mjs";

const line = (agent, event, time = 5) => ({ kind: "event", agent, time, event });
const at = (name, type, more) => line(`agent/${name}`, { type, path: `agent/${name}`, ...more });

/** Who waits for whom, by their places. */
const SHAPES = {
  chain: [[], [0], [1], [2]],
  fork: [[], [0], [0], [1, 2], []],
  wide: [[], [], [], [], [], [0, 1, 2, 3, 4], [5], [0, 6]],
  crossed: [[], [], [1], [0], [2, 3], [0]],
};

/** The corners of a wire, its round ones as points. */
const points = (d) => [...d.matchAll(/[MLQ ]?(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

test("each worker stands below those it waits for, none touches another, and no wire crosses a card", () => {
  for (const [name, after] of Object.entries(SHAPES))
    for (const width of [284, 460, 720, 1100]) {
      const p = order(after, 110, width);
      p.workers.forEach((b, i) => {
        assert.ok(b.x >= 0 && b.x + b.w <= width && b.w >= 200, `${name} in ${width}: ${JSON.stringify(b)}`);
        for (const d of after[i]) assert.ok(p.workers[d].y + CARD.high < b.y, `${name} in ${width}: ${i} below ${d}`);
        for (const d of p.workers.slice(i + 1))
          assert.ok(d.x >= b.x + b.w || b.x >= d.x + d.w || d.y >= b.y + CARD.high || b.y >= d.y + CARD.high, `${name} in ${width}`);
      });
      assert.equal(
        p.wires.length,
        after.reduce((n, a) => n + Math.max(1, a.length), 0),
      );
      for (const w of p.wires) {
        const way = points(w.d);
        for (let i = 1; i < way.length; i++) {
          const [[ax, ay], [bx, by]] = [way[i - 1], way[i]];
          for (const b of p.workers) {
            const [l, r] = [Math.min(ax, bx), Math.max(ax, bx)];
            const [t, u] = [Math.min(ay, by), Math.max(ay, by)];
            assert.ok(r <= b.x || l >= b.x + b.w || u <= b.y || t >= b.y + CARD.high, `${name} in ${width}: ${w.from} to ${w.to} ${w.d}`);
          }
        }
      }
    }
  assert.deepEqual(stepsOf([[1], [0]]).length, 2, "a circle, which the agent does not make, does not hang");
});

/** Whether two wires share a piece that is more than a point. */
const joined = (a, b) => {
  const pieces = (d) => points(d).flatMap((p, i, all) => (i ? [[all[i - 1], p]] : []));
  const both = ([a, b], [c, d]) => Math.min(Math.max(a, b), Math.max(c, d)) - Math.max(Math.min(a, b), Math.min(c, d));
  return pieces(a.d).some(([p, q]) =>
    pieces(b.d).some(([r, s]) =>
      [0, 1].some((x) => p[x] === q[x] && r[x] === s[x] && p[x] === r[x] && both([p[1 - x], q[1 - x]], [r[1 - x], s[1 - x]]) > 8),
    ),
  );
};

test("two wires share a piece only where both of either end belong together", () => {
  for (const after of [
    [[], [], [1], [0]],
    [[], [], [0], [1]],
    [[], [], [0], [0, 1]],
    [[], [], [], [2], [0], [1]],
    [[], [], [0, 1], [0, 1]],
    [[], [], [], [0, 1], [1, 2]],
  ]) {
    const { wires } = order(after, 110, 1100);
    const own = wires.filter((w) => w.from >= 0);
    for (const a of own)
      for (const b of own)
        if (a.from !== b.from && a.to !== b.to && joined(a, b))
          assert.ok(after[a.to].includes(b.from) || after[b.to].includes(a.from), `${JSON.stringify(after)}: ${a.d} and ${b.d}`);
  }
  const [apart, all] = [
    [[], [], [1], [0]],
    [[], [], [0, 1], [0, 1]],
  ].map((after) =>
    order(after, 110, 1100)
      .wires.map((w) => w.d)
      .sort(),
  );
  assert.notDeepEqual(new Set(apart), new Set(all));
});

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
  '[...document.querySelectorAll(".node.card-of")].map(e => e.querySelector(".cut").textContent + ":" + e.querySelector(".now-at").textContent).join("|")';

test("in the window: who waits says for whom, and starts by itself", async () => {
  await start("swarm in turns");
  await app.see(".team .is-waiting", "等待你确认");
  await app.see(".team .is-queued", "等 cli、export 做完");
  await app.click(".team .all .plain", "查看 Swarm");
  await app.is(
    cards,
    "store:保存好了：NoteStore 有 add、list、remove，9 个测试通过。|cli:编辑 cli.js|export:等待你确认|readme:等 cli、export 做完",
  );
  await app.see(".node.is-queued .part", "说明文档");
  await app.is('document.querySelectorAll(".graph g path").length', 5);
  await app.is('document.querySelector(".node.is-queued").disabled', true);
  await app.click(".ask .main", "允许");
  await app.see(".far", "已完成 4/4");
});
