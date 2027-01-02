// What an agent does in the desktop programs of the user, for people to read: "在记事本里点击“保存”" and not
// "computer_act e12". A call names windows and elements by refs; what those are stands in the results before it, which
// the library writes with everything a program says in quotes, so that no program can pass for one of its lines. Pure.
import { type ComputerTool, computerTool } from "../../../shared/computer.ts";
import { baseName } from "../../parts/path.ts";
import type { T, Word } from "../../words.ts";
import { nameIn } from "./program-name.ts";

interface Element {
  role: string;
  name: string;
  /** The program that it is in, by its file. */
  program: string;
}
/** What one agent was told of the programs: the program of each window, and the elements, by their refs. */
export interface Shown {
  windows: Readonly<Record<string, string>>;
  elements: Readonly<Record<string, Element>>;
  /** What programs call themselves, by their files. The app tells this, not a result. */
  names: Readonly<Record<string, string>>;
}
export const UNSHOWN: Shown = { windows: {}, elements: {}, names: {} };

/** One thing done to an element. What is "" is not known, or not there. */
export interface Touch {
  does: string;
  role: string;
  name: string;
  value: string;
  /** Where the element is, by the program's file. */
  program?: string;
}
/** What a call does. `program`: its file, or its whole path; "" for all of them. The first one, when it is for several. */
export interface Use {
  tool: ComputerTool;
  program: string;
  /** As in Shown. */
  names?: Shown["names"];
  touches: Touch[];
}

const QUOTED = '"(?:[^"\\\\]|\\\\.)*"';
/** `w3 "notepad.exe" "Untitled": act`, as windows are listed. */
const LISTED = new RegExp(`^(w\\d+) (${QUOTED}) ${QUOTED}:`);
/** `w3 "Untitled" of "notepad.exe": act`, the first line of a look. */
const LOOKED = new RegExp(`^(w\\d+) ${QUOTED} of (${QUOTED}):`);
/** `1. press on e12 button "Save": confirmed`, one step of several. */
const DONE = /^\d+\. .*? on (e\d+)\b/;
/** `   opened: w5 "Save as", w6 "Fonts"`, after a step. */
const OPENED = /^ {3}opened: /;
const ELEMENT = new RegExp(`^\\s*(?:[+~] )?(e\\d+) ([\\w-]+)(?: (${QUOTED}))?`);

const said = (quoted: string | undefined): string => (quoted ? (JSON.parse(quoted) as string) : "");

/** What the agent knows after a result. */
export function shown(before: Shown, result: string): Shown {
  const windows: Record<string, string> = { ...before.windows };
  const elements: Record<string, Element> = { ...before.elements };
  let program = "";
  for (const line of result.split("\n")) {
    const [, ref, file] = LISTED.exec(line) ?? LOOKED.exec(line) ?? [];
    if (ref) {
      program = said(file);
      windows[ref] = program;
      continue;
    }
    const done = DONE.exec(line.replaceAll(new RegExp(QUOTED, "g"), ""))?.[1];
    if (done) program = elements[done]?.program ?? "";
    else if (OPENED.test(line))
      for (const [opened] of line.replaceAll(new RegExp(QUOTED, "g"), "").matchAll(/w\d+/g)) windows[opened] = program;
    else {
      const [, element, role = "", name] = ELEMENT.exec(line) ?? [];
      if (element) elements[element] = { role, name: said(name), program };
    }
  }
  return { ...before, windows, elements };
}

const fileOf = (program: string): string => baseName(program).toLowerCase();

/** What a program is called, where it may have told that itself. */
export const calledBy = (program: string, names: Shown["names"] | undefined, t: T): string => nameIn(program, t, names?.[fileOf(program)]);

/** Whether a call does something in a program. */
export const isIn = (use: Use, program: string): boolean =>
  [use.program, ...use.touches.map((touch) => touch.program ?? "")].some((one) => fileOf(one) === fileOf(program));

/** What is known once a program has told its name. */
export const withName = (known: Shown, program: string, name: string): Shown =>
  known.names[fileOf(program)] === name ? known : { ...known, names: { ...known.names, [fileOf(program)]: name } };

/** What a call does; null when it is for no program. */
export function workOf(tool: string, input: Record<string, unknown>, known: Shown): Use | null {
  const kind = computerTool(tool);
  if (!kind) return null;
  const word = (v: unknown) => (typeof v === "string" ? v : "");
  const { names } = known;
  if (kind === "computer_windows") return { tool: kind, program: "", names, touches: [] };
  if (kind === "computer_open") return { tool: kind, program: word(input.program), names, touches: [] };
  if (kind === "computer_look") return { tool: kind, program: known.windows[word(input.window)] ?? "", names, touches: [] };
  const steps = (Array.isArray(input.steps) ? input.steps : []) as (Record<string, unknown> | null)[];
  const touches = steps.map((step) => {
    const ref = word(step?.element);
    const element = known.elements[ref];
    // One that nobody has heard of is refused; until then it goes by its ref.
    return {
      does: word(step?.do),
      role: element?.role ?? "",
      name: element ? element.name : ref,
      value: word(step?.value),
      ...(element && { program: element.program }),
    };
  });
  return { tool: kind, program: touches.find((touch) => touch.program)?.program ?? "", names, touches };
}

/** A step in the library's words, such as `press button "Send"` or `set "Ada" on field "Name"`. */
export function touchIn(words: string): Touch {
  const [, does = "", value, role = "", name] = new RegExp(`^(\\w+) (?:(${QUOTED}) on )?([\\w-]+) (${QUOTED})$`, "s").exec(words) ?? [];
  return { does, role, name: said(name), value: said(value) };
}

const VERBS: Record<string, Word> = {
  press: "点击",
  set: "填入",
  check: "勾选",
  uncheck: "取消勾选",
  select: "选择",
  expand: "打开",
  collapse: "收拢",
  scroll: "滚动",
  show: "滚动到",
  key: "按下",
};
const ROLES: Record<string, Word> = {
  button: "按钮",
  link: "链接",
  field: "输入框",
  document: "输入框",
  combo: "列表",
  list: "列表",
  checkbox: "复选框",
  radio: "单选框",
};

/** An element by its name, or by what it is where it has none. */
export const elementOf = ({ role, name }: Pick<Touch, "role" | "name">, t: T): string =>
  name ? `“${name}”` : t(ROLES[role] ?? "窗口中的一处");

/** What is done and to what: "填入", "“你好”". */
export const touched = (touch: Touch, t: T): [verb: string, what: string] => {
  const { does, value } = touch;
  const what = does === "key" ? value : value && (does === "set" || does === "select") ? `“${value}”` : elementOf(touch, t);
  return [t(VERBS[does] ?? "使用"), what];
};

/** What a call does in a word or two, and to what: "在记事本里点击", "“7”、“8”，按下 Enter，在画图里点击 “保存”". */
export function usedAs({ tool, program, names, touches }: Use, t: T): [verb: string, what: string] {
  if (tool === "computer_windows") return [t("读取"), t("打开的窗口")];
  const nameOf = (one: string) => (one ? calledBy(one, names, t) : t("一个程序"));
  if (tool !== "computer_act") return [t(tool === "computer_open" ? "打开" : "读取"), nameOf(program)];
  const inside = (one: string) => t("在{}里").replace("{}", () => nameOf(one));
  let at = program;
  const groups: [verb: string, what: string[]][] = [];
  for (const touch of touches) {
    const [begun, what] = touched(touch, t);
    const moved = !!touch.program && touch.program !== at;
    if (moved) at = touch.program!;
    // It stands within the line.
    const verb = `${moved ? inside(at) : ""}${begun.toLowerCase()}`;
    const last = groups.at(-1);
    if (last?.[0] === verb) last[1].push(what);
    else groups.push([verb, [what]]);
  }
  const [first, ...rest] = groups.map(([verb, what]) => [verb, what.join(t("、"))] as const);
  return [
    `${inside(program)}${first?.[0] ?? t("使用").toLowerCase()}`,
    [first?.[1] ?? "", ...rest.map((one) => one.join(" "))].join(t("，")),
  ];
}

/** A result without what is only for the model. */
export const readable = (result: string): string =>
  result
    .split("\n")
    .filter((line) => !/^ *\[(end of )?window content \w+[:\]]|^ {3}next: /.test(line))
    .map((line) =>
      line
        .replace(/^(\s*(?:[+~] )?)e\d+ /, "$1")
        .replace(/^(\d+\. .*? on )e\d+ /, "$1")
        .replace(/^w\d+ /, "")
        .replace(/ @-?\d+,-?\d+$/, ""),
    )
    .join("\n");
