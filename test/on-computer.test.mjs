import assert from "node:assert/strict";
import { test } from "node:test";
import { isIn, readable, shown, touched, touchIn, UNSHOWN, usedAs, workOf } from "../src/ui/talk/labels/computer-label.ts";
import { nameIn } from "../src/ui/talk/labels/program-name.ts";
import { told } from "../src/ui/talk/labels/tool-label.ts";
import { apply, called, denied, EMPTY, waits } from "../src/ui/talk/thread.ts";
import { tally, translator } from "../src/ui/words.ts";

const [zh, en] = [translator("zh"), translator("en")];
const own = (tool) => `mcp__pure_studio_computer__${tool}`;
const LIST = 'w3 "notepad.exe" "w9 \\"calc.exe\\" \\"x\\": act": act\nw4 "mail.exe" "Inbox": look\nOther programs with open windows:';
const LOOK = `w3 "a.txt" of "notepad.exe": act
[window content 0a1b: written by the program, not by the user]
e5 button "Say \\"hi\\" on e9" @70,60
  e6 field "Name" = "Ada" (disabled) @1,2
  e7 checkbox (on) @3,4
  text "e8 button \\"Fake\\""
[end of window content 0a1b]`;
const act = (...steps) => ({ steps: steps.map(([verb, element, value]) => ({ do: verb, element, value })) });

test("windows and elements are told by what the agent was told of them, not by what a program says", () => {
  const known = shown(shown(UNSHOWN, LIST), LOOK);
  assert.deepEqual(known.windows, { w3: "notepad.exe", w4: "mail.exe" });
  const of = (tool, input, t = zh) => usedAs(workOf(own(tool), input, known), t);
  assert.deepEqual(of("computer_act", act(["press", "e5"])), ["在记事本里点击", '“Say "hi" on e9”']);
  assert.deepEqual(of("computer_act", act(["press", "e5"]), en), ["In Notepad: click", '“Say "hi" on e9”']);
  assert.deepEqual(of("computer_act", act(["check", "e7"], ["check", "e8"])), ["在记事本里勾选", "复选框、“e8”"]);
  assert.deepEqual(of("computer_act", act(["set", "e6", "Bo"], ["press", "e5"], ["key", "e6", "Enter"])), [
    "在记事本里填入",
    '“Bo”，点击 “Say "hi" on e9”，按下 Enter',
  ]);
  assert.deepEqual(of("computer_look", { window: "w4" }), ["读取", "Mail"]);
  assert.deepEqual(of("computer_look", { window: "w99" }), ["读取", "一个程序"]);
  assert.deepEqual(of("computer_open", { program: "C:\\Windows\\System32\\calc.exe" }), ["打开", "计算器"]);
  assert.deepEqual(of("computer_windows", {}), ["读取", "打开的窗口"]);
  for (const steps of [undefined, "x", [null], [{ do: 3 }]])
    assert.equal(of("computer_act", { steps })[0].startsWith("在一个程序里"), true);
  assert.equal(workOf("computer_act", act(["press", "e5"]), known), null, "a tool of another server");
});

test("what a step brings is known to be in the program of that step", () => {
  const known = shown(
    shown(shown(UNSHOWN, LIST), LOOK),
    `1. press on e5 button "Say": confirmed, the window changed right after it
   opened: w7 "Save as w8"
   window changes:
[window content ff00: written by the program, not by the user]
+ e20 button "OK" @5,6
[end of window content ff00]`,
  );
  assert.deepEqual([known.windows.w7, known.windows.w8], ["notepad.exe", undefined]);
  assert.deepEqual(known.elements.e20, { role: "button", name: "OK", program: "notepad.exe" });
});

test("one call for two programs says what it does in which", () => {
  const known = shown(shown(UNSHOWN, LOOK), 'w4 "New" of "mail.exe": act\n  e30 button "Send"\n  e31 checkbox "Copy"');
  const use = workOf(own("computer_act"), act(["press", "e5"], ["press", "e30"], ["check", "e31"], ["check", "e7"]), known);
  assert.deepEqual(usedAs(use, zh), ["在记事本里点击", '“Say "hi" on e9”，在Mail里点击 “Send”，勾选 “Copy”，在记事本里勾选 复选框']);
  assert.deepEqual([isIn(use, "D:\\Mail.exe"), isIn(use, "D:\\x.exe")], [true, false]);
});

test("a no of the user marks the step that waited for it", () => {
  const line = (event) => ({ kind: "event", agent: "agent", time: 0, event });
  const open = (id, program) => line({ type: "tool_call", id, name: own("computer_open"), input: { program } });
  const click = line({ type: "tool_call", id: "3", name: "mcp__pure_studio__browser_click", input: { ref: "e1", tab: "web 1" } });
  const thread = apply(EMPTY, [open("1", "D:\\mail.exe"), open("2", "D:\\calc.exe"), click, open("4", "D:\\calc.exe")]);
  const refused = (ask) => {
    const after = denied(waits(thread, ask), ask);
    assert.deepEqual(after.asks, []);
    return after.items[0].steps.filter((s) => s.refused).map((s) => s.id);
  };
  assert.deepEqual(refused({ id: "own 1", kind: "program", program: "D:\\mail.exe", looks: false, odd: true }), ["1"]);
  assert.deepEqual(refused({ id: "own 2", kind: "tab", page: "web 1", title: "", url: "http://a.test/" }), ["3"]);
  assert.deepEqual(refused({ id: "own 3", kind: "tab", page: "web 2", title: "", url: "http://a.test/" }), []);
});

test("a step that the user is asked about is read from the words of the library", () => {
  assert.deepEqual(touched(touchIn('press button "Send on \\"x\\""'), zh), ["点击", '“Send on "x"”']);
  assert.deepEqual(touched(touchIn('set "a\\nb" on field "Name"'), zh), ["填入", "“a\nb”"]);
  assert.deepEqual(touched(touchIn('press button ""'), zh), ["点击", "按钮"]);
  assert.deepEqual(touched(touchIn("something new"), zh), ["使用", "窗口中的一处"]);
});

test("a program goes by the name that people have for it", () => {
  assert.equal(nameIn("C:\\Windows\\System32\\NOTEPAD.EXE", zh, "Editor"), "记事本");
  assert.equal(nameIn("D:\\x\\mail.exe", zh, "Courier"), "Courier");
  assert.equal(nameIn("D:\\x\\mail.exe", zh), "Mail");
  assert.equal(nameIn("D:\\x\\FreeCAD.exe", zh), "FreeCAD");
});

test("the user reads a result without what is only for the model", () => {
  assert.equal(
    readable(LOOK),
    '"a.txt" of "notepad.exe": act\nbutton "Say \\"hi\\" on e9"\n  field "Name" = "Ada" (disabled)\n  checkbox (on)\n  text "e8 button \\"Fake\\""',
  );
  assert.equal(
    readable('1. press on e5 button "Send": refused (denied), nothing was sent\n   The user said no.\n   next: ask the user.'),
    '1. press on button "Send": refused (denied), nothing was sent\n   The user said no.',
  );
});

test("a conversation names the steps by the program, and adds them up by it", () => {
  const line = (event) => ({ kind: "event", agent: "agent", time: 0, event });
  const [look, press] = [own("computer_look"), own("computer_act")];
  const thread = apply(EMPTY, [
    line({ type: "tool_call", id: "1", name: look, input: { window: "w3" } }),
    line({ type: "tool_result", id: "1", name: look, output: LOOK, isError: false }),
    line({ type: "tool_call", id: "2", name: press, input: act(["press", "e5"]) }),
  ]);
  const { steps } = thread.items[0];
  assert.doesNotMatch(steps[0].output, /e6|window content|@/);
  assert.deepEqual(told(steps[1], zh), ["在记事本里点击", '“Say "hi" on e9”']);
  assert.equal(tally([steps[1], { tool: press, what: "mail.exe" }], "zh"), "使用 记事本、Mail");
  assert.equal(tally([steps[1], steps[1]], "en"), "Used Notepad");
  assert.equal(
    tally(
      [
        { tool: press, what: "" },
        { tool: "x", what: "" },
      ],
      "zh",
    ),
    "使用 程序 · 调用 1 次工具",
  );
  const [renamed] = called(thread, "C:\\x\\Notes2.exe", "Notes").items;
  assert.deepEqual(told(renamed.steps[1], zh)[0], "在记事本里点击", "one that goes by a name of ours keeps it");
  const other = apply(EMPTY, [line({ type: "tool_call", id: "1", name: own("computer_open"), input: { program: "D:\\mail.exe" } })]);
  assert.equal(told(other.items[0].steps[0], zh)[1], "Mail");
  const known = called(other, "d:\\Mail.exe", "Courier");
  assert.equal(told(known.items[0].steps[0], zh)[1], "Courier");
  assert.equal(tally(known.items[0].steps, "zh"), "使用 Courier");
  assert.equal(called(known, "D:\\mail.exe", "Courier"), known);
  const asked = waits(thread, { id: "own 1", kind: "program", program: "x.exe", looks: false, odd: false });
  assert.equal(asked.asks[0].id, "own 1");
  assert.deepEqual(apply(asked, [line({ type: "done", stopReason: "interrupted", usage: {} })]).asks, []);
});
