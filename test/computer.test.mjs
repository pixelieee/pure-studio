// The desktop programs that an agent may use: what the user is asked, what is refused whatever they say, who has them,
// and what is left when it is over. The library behind it is a stand-in.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";
import { Asks } from "../src/main/agent/own-asks.ts";
import { Computer } from "../src/main/computer/computer.ts";
import { loadLibrary } from "../src/main/computer/library.ts";
import { toolsOf } from "../src/main/computer/tools.ts";

const NOTEPAD = "C:\\Windows\\System32\\notepad.exe";
const MAIL = "D:\\Tools\\mail.exe";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const CODE = "C:\\Program Files\\Code\\Code.exe";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "computer-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
process.env.FAKE_DID = path.join(dir, "did");
process.env.SystemRoot = "C:\\Windows";
process.env.ProgramFiles = "C:\\Program Files";
const did = () => (fs.existsSync(process.env.FAKE_DID) ? fs.readFileSync(process.env.FAKE_DID, "utf8").trim().split("\n") : []);
const library = await loadLibrary(path.join(import.meta.dirname, "fake-computer"));

let asks;
let computer;
let news;
/** What the user says to each question. */
let says;
let plan;
beforeEach(() => {
  fs.rmSync(process.env.FAKE_DID, { force: true });
  news = [];
  says = () => ({ allow: true });
  plan = false;
  asks = new Asks((n) => {
    news.push(n);
    const answer = n.kind === "ask" && says(n.ask);
    if (answer) asks.settle(n.ask.id, answer);
    return true;
  });
  computer = begin("C:\\Apps\\Studio\\studio.exe");
});
/** `own`: the program that the app runs in. */
const begin = (own) =>
  new Computer({
    library,
    asks,
    tell: (n) => news.push(n),
    plans: async () => plan,
    icon: async () => undefined,
    own,
  });
const asked = () => news.filter((n) => n.kind === "ask").map((n) => n.ask);
const never = new AbortController().signal;
/** The agent of a task: gives the text of a result. */
const agentOf = (task) => {
  const runs = computer.begin(task);
  return async (tool, input = {}, signal = never) => (await runs(`computer_${tool}`, input, signal))[0].text;
};
const act = (...steps) => ({ steps: steps.map(([verb, element, value]) => ({ do: verb, element, ...(value && { value }) })) });

test("without a library, and with something else in its place, there is none", async () => {
  assert.equal(await loadLibrary(undefined), null);
  const { error } = console;
  const said = [];
  console.error = (line) => said.push(line);
  fs.writeFileSync(path.join(dir, "index.js"), "export const createHand = 1;");
  assert.equal(await loadLibrary(dir), null);
  assert.equal(await loadLibrary(path.join(dir, "none")), null);
  console.error = error;
  assert.equal(said.length, 2);
  assert.match(said[0], /^PURE_STUDIO_COMPUTER: /);
});

test("an agent is told of the four tools that this app knows, and which only look", () => {
  const tools = toolsOf(library);
  assert.deepEqual(
    tools.map((t) => [t.name, t.annotations.readOnlyHint]),
    [
      ["computer_windows", true],
      ["computer_open", false],
      ["computer_look", true],
      ["computer_act", false],
    ],
  );
  assert.match(tools[0].description, /use the browser tools for web pages/);
});

test("the user is asked once about each program of a task, and not again for a step in it", async () => {
  const use = agentOf("a");
  assert.match(await use("windows"), /"C:.*notepad\.exe": the user has not allowed this program[\s\S]*computer_open: the user is asked/);
  await assert.rejects(use("look", { window: "w1" }), /not allowed this program/);
  assert.match(await use("open", { program: NOTEPAD }), /^w1 "notepad\.exe"/);
  await use("open", { program: NOTEPAD.toUpperCase() });
  await use("act", act(["set", "e1", "牛奶"], ["press", "e2"]));
  assert.deepEqual(did(), ['set "牛奶" on document "文本编辑器"', 'press button "保存"']);
  assert.deepEqual(asked(), [{ id: "own 1", kind: "program", program: NOTEPAD, looks: false, odd: false }]);
  await use("open", { program: MAIL });
  assert.deepEqual([asked().length, asked()[1].name, asked()[1].odd], [2, "Courier", true], "one from anywhere shows where it is");
  // Another task is asked for itself.
  computer.over("a", false);
  await assert.rejects(agentOf("b")("look", { window: "w1" }), /not allowed/);
});

test("a program that the library allows less in than everything is only looked at, and its warning is shown", async () => {
  const use = agentOf("a");
  assert.match(await use("open", { program: "D:\\Tools\\later.exe" }), /nothing can be typed there\. It can only be looked at/);
  assert.deepEqual([asked()[0].looks, asked()[0].warning], [true, "It is not known who made this program."]);
  await use("look", { window: "w6" });
  await assert.rejects(use("act", act(["press", "e31"])), /not_allowed/);
  assert.deepEqual(did(), []);
});

test("two calls at once about one program ask one question", async () => {
  const use = agentOf("a");
  says = () => null;
  const both = [use("open", { program: NOTEPAD }), use("open", { program: NOTEPAD })];
  while (!asked().length) await new Promise(setImmediate);
  asks.settle(asked()[0].id, { allow: true });
  await Promise.all(both);
  assert.equal(asked().length, 1);
});

test("a no counts until the turn is over, with what the user says to it", async () => {
  const use = agentOf("a");
  says = () => ({ allow: false, reason: "用我的编辑器" });
  await assert.rejects(use("open", { program: NOTEPAD }), /has said no to this program.*They said: 用我的编辑器/);
  await assert.rejects(use("open", { program: NOTEPAD }), /has said no/);
  assert.equal(asked().length, 1);
  computer.over("a", false);
  says = () => ({ allow: true });
  await use("open", { program: NOTEPAD });
  assert.equal(asked().length, 2);
});

test("a program that was not used for two hours is asked about again", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const use = agentOf("a");
  await use("open", { program: NOTEPAD });
  t.mock.timers.tick(100 * 60_000);
  await use("look", { window: "w1" });
  t.mock.timers.tick(100 * 60_000);
  await use("look", { window: "w1" });
  t.mock.timers.tick(121 * 60_000);
  await assert.rejects(use("look", { window: "w1" }), /not allowed/);
});

test("a step that may be impossible to undo is asked about each time", async () => {
  const use = agentOf("a");
  await use("open", { program: MAIL });
  says = (ask) => ({ allow: ask.kind !== "step", reason: "先别发" });
  await assert.rejects(use("act", act(["press", "e12"])), /refused \(denied\)[\s\S]*The user said: 先别发/);
  assert.deepEqual(did(), []);
  says = () => ({ allow: true });
  await use("act", act(["press", "e12"]));
  await use("act", act(["press", "e12"]));
  assert.deepEqual(did(), ['press button "Send"', 'press button "Send"']);
  const { does, receiver, window, fields } = asked().at(-1);
  assert.deepEqual(
    [asked().length, does, receiver, window, fields[1].value],
    [4, 'press button "Send"', "ada@example.org", "新邮件", "三点见"],
  );
});

test("terminals and this app are never used, and nobody is asked", async () => {
  const use = agentOf("a");
  await assert.rejects(use("open", { program: "C:\\Program Files\\WindowsApps\\WindowsTerminal.exe" }), /a terminal or shell/);
  const own = path.join(dir, "studio.exe");
  fs.writeFileSync(own, "");
  computer = begin(own);
  await assert.rejects(agentOf("a")("open", { program: own }), /an agent app/);
  assert.deepEqual(asked(), []);
});

test("browsers and code editors are only looked at, and the agent hears what to use instead", async () => {
  const use = agentOf("a");
  assert.match(await use("open", { program: CHROME }), /: look\n.*Use the browser tools for web pages/);
  assert.match(await use("open", { program: CODE }), /: look\n.*Use your own tools for files and commands/);
  assert.deepEqual(
    asked().map((a) => a.looks),
    [true, true],
  );
  await assert.rejects(use("act", act(["press", "e21"])), /not_allowed[\s\S]*Use your own tools/);
  assert.deepEqual(did(), []);
});

test("only a program that is there can be opened, by its whole path", async () => {
  const use = agentOf("a");
  const script = path.join(dir, "x.bat");
  const program = path.join(dir, "draw.exe");
  fs.writeFileSync(script, "");
  for (const one of ["notepad", undefined, script, program]) await assert.rejects(use("open", { program: one }), /full path/);
  fs.writeFileSync(program, "");
  await use("open", { program });
  assert.deepEqual(did(), [`start ${path.win32.basename(program)}`]);
});

test("while a plan is made programs are looked at, and nothing is opened or done", async () => {
  const use = agentOf("a");
  plan = true;
  const program = path.join(dir, "plan.exe");
  fs.writeFileSync(program, "");
  await assert.rejects(use("open", { program }), /Only a plan/);
  await use("open", { program: NOTEPAD });
  await use("look", { window: "w1" });
  await assert.rejects(use("act", act(["press", "e2"])), /Only a plan/);
  assert.deepEqual(did(), []);
});

test("one task at a time has the programs, until its turn is over", async () => {
  const [a, b] = [agentOf("a"), agentOf("b")];
  await a("open", { program: NOTEPAD });
  await assert.rejects(b("open", { program: NOTEPAD }), /Another task/);
  await b("windows");
  computer.over("a", false);
  await b("open", { program: NOTEPAD });
  await assert.rejects(a("look", { window: "w1" }), /Another task/);
  computer.over("b", true);
  await a("look", { window: "w1" });
});

test("a stop ends the step under way and the question that waits, and holds until the user writes again", async () => {
  const use = agentOf("a");
  await use("open", { program: NOTEPAD });
  const hangs = use("act", act(["press", "e3"], ["press", "e2"]));
  hangs.catch(() => {});
  while (!news.at(-1).now?.at) await new Promise(setImmediate);
  assert.deepEqual(news.at(-1).now.at, { x: 600 / 640, y: 20 / 420, wide: 640 / 420 });
  computer.stop("a");
  assert.equal(news.at(-1).now, null, "it is shown no more, at once");
  await assert.rejects(hangs, /cancelled/);
  await assert.rejects(use("act", act(["press", "e2"])), /stopped|cancelled/);
  computer.over("a", false);
  await assert.rejects(use("act", act(["press", "e2"])), /stopped/, "a call that comes when the turn is over");
  assert.deepEqual(did(), []);
  computer.goOn("a");
  says = () => null;
  const waits = use("open", { program: MAIL });
  while (asked().length < 2) await new Promise(setImmediate);
  computer.stop("a");
  asks.drop("a");
  await assert.rejects(waits, /did not answer/);
  assert.deepEqual(news.at(-1), { task: "a", kind: "settled", id: asked()[1].id });
  computer.over("a", false);
  computer.goOn("a");
  await use("act", act(["press", "e2"]));
  assert.deepEqual(did(), ['press button "保存"']);
});

test("a question goes when nobody waits for its answer, and that is no answer", async () => {
  const use = agentOf("a");
  says = () => null;
  const call = new AbortController();
  const waits = use("open", { program: NOTEPAD }, call.signal);
  while (!asked().length) await new Promise(setImmediate);
  call.abort();
  await assert.rejects(waits);
  assert.equal(news.at(-1).kind, "settled");
  says = () => ({ allow: true });
  await use("open", { program: NOTEPAD });
});

test("what is used now is told, and no more after a minute without use, or with the end of the turn", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const use = agentOf("a");
  await use("open", { program: NOTEPAD });
  await use("look", { window: "w1" });
  assert.deepEqual(news.at(-1), { task: "a", now: { program: NOTEPAD, title: "购物单.txt - 记事本" } });
  const first = await computer.picture("a", "", 720);
  assert.match(first.url, /^data:image\/jpeg;base64,/);
  assert.equal(await computer.picture("a", first.stamp, 720), "same");
  assert.equal(await computer.show("a"), true);
  assert.deepEqual(did(), ["show w1"]);
  await use("open", { program: "C:\\Program Files\\Code\\Code.exe" });
  await use("look", { window: "w4" });
  assert.ok(await computer.picture("a", first.stamp, 720), "a stamp is one of its window");
  assert.equal(await computer.show("a"), false, "one that is gone is no error");
  await use("look", { window: "w1" });
  t.mock.timers.tick(60_000);
  assert.equal(news.at(-1).now, null);
  assert.equal(await computer.picture("a", "", 720), null);
  await use("act", act(["press", "e2"]));
  assert.deepEqual(news.at(-1).now.at, { x: 70 / 640, y: 60 / 420, wide: 640 / 420 });
  computer.over("a", false);
  assert.equal(news.at(-1).now, null);
});
