// The order of the sidebar's rows: what is news stands on top, and nothing moves under the user's hand.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE } from "../src/ui/crew/swarm.ts";
import { foremost, order, twinsIn } from "../src/ui/side/side-order.ts";
import { EMPTY } from "../src/ui/talk/thread.ts";

const settings = { projects: ["a", "b"], pinned: [], archived: [] };
const meta = (id, updated) => ({ id, cwd: "a", title: id, model: "m", updated });
/** `is`: idle, running, waiting or unread. */
const task = (id, is = "idle", over = {}) => ({
  id,
  project: "a",
  title: id,
  state: { session: `s-${id}` },
  swarm: ALONE,
  unread: is === "unread",
  thread: { ...EMPTY, running: is === "running" || is === "waiting", asks: is === "waiting" ? [{ id: "1" }] : [] },
  ...over,
});
const state = (tasks, { open = null, saved = {}, ...more } = {}) => ({ boot: { settings: { ...settings, ...more } }, tasks, open, saved });
const keys = (rows) => rows.map((r) => r.key.replace("s-", "")).join(" ");
const see = (o) => [keys(o.active), keys(o.projects.a.filter((r) => !r.old))];
const crew = (n, over = false) => ({ ...ALONE, over, workers: Array.from({ length: n }, (_, i) => ({ name: `w${i}` })) });

test("by time the tasks of all projects are in one list, and changing to it loses none", () => {
  const saved = {
    a: [meta("a1", 900), meta("a2", 300)],
    b: [meta("b1", 500), ...Array.from({ length: 14 }, (_, i) => meta(`old${i}`, 100 - i))],
  };
  const by = order(state([task("run", "running")], { saved }), null, false);
  const o = order(state([task("run", "running")], { saved, sideBy: "time" }), by, true);
  assert.equal(keys(o.active), "run");
  assert.deepEqual(Object.keys(o.projects), [""]);
  assert.equal(o.projects[""].length, 17);
  assert.equal(keys(o.projects[""].slice(0, 4)), "a1 b1 a2 old0");
  assert.equal(o.projects[""].filter((r) => !r.old).length, 15);
  const back = order(state([task("run", "running")], { saved }), o, true);
  assert.deepEqual([keys(back.projects.a), back.projects.b.length], ["a1 a2", 15]);
});

test("what waits stands first, then what runs or has news, the latest first; the rest is under its project", () => {
  const tasks = [
    task("run", "running"),
    task("ask", "waiting"),
    task("idle"),
    task("news", "unread"),
    task("b", "running", { project: "b" }),
  ];
  const o = order(state(tasks), null, false);
  assert.deepEqual(see(o), ["ask b news run", "idle"]);
  assert.deepEqual(o.projects.b, []);
  const pinned = order(state(tasks, { pinned: ["s-ask"] }), null, false);
  assert.deepEqual(see(pinned), ["b news run", "idle"]);
  assert.deepEqual(order(state([task("idle")]), null, false).active, []);
});

test("a task that is done stays where it ran until it is read", () => {
  const before = order(state([task("x", "running"), task("y", "running")]), null, false);
  assert.deepEqual(see(order(state([task("x", "running"), task("y", "unread")]), before, false)), ["y x", ""]);
});

test("five tasks of a project, open or not, the latest first; the older ones wait", () => {
  const saved = { a: [9, 8, 7, 6, 5, 4, 3].map((n) => meta(`s-${n}`, n)) };
  const o = order(state([task("4")], { saved }), null, false);
  assert.deepEqual([see(o)[1], o.projects.a.length], ["9 8 7 6 5", 7]);
  // Found by the search, an older one shows while it is in front.
  assert.equal(see(order(state([task("4")], { saved, open: "4" }), o, false))[1], "9 8 7 6 5 4");
  assert.equal(see(order(state([], { saved, archived: ["s-8"] }), null, false))[1], "9 7 6 5 4");
});

test("a task stands by its last turn, also while the list is older, and comes back there", () => {
  const ended = task("x", "idle", { thread: { ...EMPTY, items: [{ kind: "end", id: 1, at: 5, took: 1, edited: false }] } });
  const saved = { a: [meta("s-4", 4), meta("s-6", 6), meta("s-x", 2)] };
  const o = order(state([ended], { saved }), null, false);
  assert.equal(see(o)[1], "6 x 4");
  const without = order(state([], { saved, archived: ["s-x"] }), o, true);
  assert.equal(see(without)[1], "6 4");
  const again = { a: [meta("s-6", 6), meta("s-x", 5), meta("s-4", 4)] };
  assert.equal(see(order(state([], { saved: again }), without, true))[1], "6 x 4");
});

test("the task in front stays where it was clicked until it is used, and once it is up until it is left", () => {
  const saved = { a: [meta("s-3", 3), meta("s-2", 2), meta("s-1", 1)] };
  let o = order(state([], { saved }), null, false);
  const step = (tasks, open, list = saved) => {
    o = order(state(tasks, { saved: list, open }), o, false);
    return see(o);
  };
  assert.deepEqual(step([task("2")], "2"), ["", "3 2 1"], "opened in its place");
  const later = { a: [meta("s-2", 4), meta("s-3", 3), meta("s-1", 1)] };
  assert.deepEqual(step([task("2")], "2", later), ["", "2 3 1"], "used, and the first");
  assert.deepEqual(step([task("1")], "1", later), ["", "2 3 1"], "opened in its place");
  assert.deepEqual(step([task("1", "running")], "1", later), ["1", "2 3"], "a message was sent");
  assert.deepEqual(step([task("1")], "1", later), ["1", "2 3"], "done before one's eyes, and still there");
  assert.deepEqual(step([task("2", "running")], null, later), ["2", "3 1"]);
  assert.deepEqual(step([task("2", "unread")], null, later), ["2", "3 1"]);
  assert.deepEqual(step([task("2")], "2", later), ["2", "3 1"], "read, and still there");
  assert.deepEqual(step([task("2")], null, later), ["", "2 3 1"]);
});

test("in the group the task in front keeps its neighbours when others come and go", () => {
  const o = order(state([task("c", "running"), task("b", "unread"), task("a", "running")]), null, false);
  assert.equal(see(o)[0], "a b c");
  const next = [task("c", "waiting"), task("b"), task("a"), task("d", "running")];
  assert.equal(see(order(state(next, { open: "b" }), o, false))[0], "b c d");
});

test("a new task stands in the group from its start, also when it gets its session", () => {
  const start = order(state([task("n", "running", { state: null })], { open: "n" }), null, false);
  assert.deepEqual(see(start), ["n", ""]);
  const done = order(state([task("n")], { open: "n" }), start, false);
  assert.deepEqual([done.active[0].key, see(done)[0]], ["s-n", "n"]);
});

test("no row moves while the pointer is on the list; then all do", () => {
  const saved = { a: [meta("s-old", 5), meta("s-z", 4)] };
  const before = order(state([task("x", "running"), task("y", "unread")], { saved }), null, false);
  assert.deepEqual(see(before), ["y x", "old z"]);
  const now = state([task("x", "waiting"), task("y"), task("z", "running"), task("new", "running")], { saved });
  const held = order(now, before, true);
  assert.deepEqual(see(held), ["y x new", "old z"]);
  assert.deepEqual(see(order(now, held, true)), see(held), "the same again");
  assert.deepEqual(see(order(now, held, false)), ["x new z", "y old"]);
});

test("the older ones fill up what is archived, and none leaves under the pointer", () => {
  const saved = { a: [9, 8, 7, 6, 5, 4, 3].map((n) => meta(`s-${n}`, n)) };
  const front = order(state([task("3")], { saved, open: "3" }), null, false);
  assert.equal(see(front)[1], "9 8 7 6 5 3");
  assert.equal(see(order(state([task("3")], { saved }), front, true))[1], "9 8 7 6 5 3");
  const o = order(state([], { saved }), null, false);
  const without = order(state([], { saved, archived: ["s-8"] }), o, true);
  assert.equal(see(without)[1], "9 7 6 5 4");
  assert.equal(see(order(state([], { saved }), without, true))[1], "9 8 7 6 5 4", "taken back, to its old place");
});

test("workers stand under a task that runs, and their number holds still under the pointer", () => {
  const count = (o) => o.active.concat(o.projects.a).map((r) => r.crew);
  const running = state([task("x", "running", { swarm: crew(2) })]);
  const o = order(running, null, false);
  assert.deepEqual(count(o), [2]);
  const more = state([task("x", "running", { swarm: crew(3) })]);
  assert.deepEqual([count(order(more, o, true)), count(order(more, o, false))], [[2], [3]]);
  const idle = order(state([task("x", "idle", { swarm: crew(2) })]), null, false);
  assert.deepEqual(count(idle), [0]);
  const clicked = state([task("x", "idle", { swarm: crew(2) })], { open: "x" });
  assert.deepEqual([count(order(clicked, idle, true)), count(order(clicked, idle, false))], [[0], [0]], "coming back moves nothing");
  const watched = order(state([task("x", "running", { swarm: crew(2) })], { open: "x" }), null, false);
  const done = order(clicked, watched, false);
  assert.deepEqual(count(done), [2], "done before one's eyes");
  assert.deepEqual(count(order(clicked, done, false)), [2]);
  assert.deepEqual(count(order(state([task("x", "idle", { swarm: crew(2) })]), done, false)), [0], "left");
  assert.deepEqual(count(order(state([task("x", "idle", { swarm: crew(2, true) })], { open: "x" }), null, false)), [0]);
});

test("titles that tasks of two projects have in common are told", () => {
  const row = (key, project, title) => ({ key, project, meta: { title } });
  const rows = [row("1", "a", "Tests"), row("2", "b", "Tests"), row("3", "a", "Login"), row("4", "a", "Login"), row("5", "b", "Other")];
  assert.deepEqual([...twinsIn(rows)], ["1", "2"]);
});

test("of many workers those stand under the task that wait, failed or work, always as many", () => {
  const of = (states) => states.split(" ").map((state, i) => ({ name: `${i}`, state }));
  const some = (states, picked = "") => [...(foremost(of(states), picked) ?? ["all"])].sort().join("");
  assert.equal(some("done done done working failed waiting done"), "all");
  assert.equal(some("done done done done working failed waiting done"), "012456");
  assert.equal(some("done done done done working failed waiting done", "7"), "014567");
  assert.equal(some("done done done done done done done done"), "012345");
});
