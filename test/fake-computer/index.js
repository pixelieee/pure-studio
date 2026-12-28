// Stands in for the library that uses desktop programs (src/main/computer/library.ts): the same calls and the same
// words, on a made-up desktop in memory. No window is opened and none is touched.
import fs from "node:fs";
import path from "node:path";

const mail = { To: "ada@example.org", Message: "三点见" };
/**
 * Each window: its program, title and elements. `most`: what is allowed there at most. `hangs`: a press there goes on
 * until it is stopped. `dark`: it gives no picture. `tall`: how high the window was when something was done there, which it is no more.
 */
const windows = [
  {
    ref: "w1",
    program: "C:\\Windows\\System32\\notepad.exe",
    title: "购物单.txt - 记事本",
    elements: [
      { ref: "e1", role: "document", name: "文本编辑器", at: [240, 160] },
      { ref: "e2", role: "button", name: "保存", at: [70, 60] },
      { ref: "e3", role: "button", name: "关闭", at: [600, 20], hangs: true },
    ],
  },
  {
    ref: "w2",
    program: "D:\\Tools\\mail.exe",
    name: "Courier",
    title: "新邮件",
    elements: [
      { ref: "e11", role: "field", name: "To", at: [240, 80], tall: 840 },
      { ref: "e12", role: "button", name: "Send", at: [80, 380], risky: true },
    ],
  },
  {
    ref: "w3",
    program: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    title: "Example",
    most: { level: "look", why: "browsers can only be looked at" },
    elements: [],
  },
  {
    ref: "w4",
    program: "C:\\Program Files\\Code\\Code.exe",
    title: "main.ts",
    elements: [{ ref: "e21", role: "button", name: "Run", at: [500, 20] }],
  },
  {
    ref: "w5",
    program: "C:\\Program Files\\WindowsApps\\WindowsTerminal.exe",
    title: "secret",
    never: "a terminal or shell",
    elements: [],
  },
  {
    ref: "w6",
    program: "D:\\Tools\\later.exe",
    title: "Later",
    dark: true,
    most: { level: "click", why: "nothing can be typed there", warning: "It is not known who made this program." },
    elements: [{ ref: "e31", role: "button", name: "Go", at: [20, 20] }],
  },
];
const [WIDTH, HEIGHT] = [640, 420];
/** With FAKE_DID, a file, each thing that was really done is written down there. */
const did = (what) => process.env.FAKE_DID && fs.appendFileSync(process.env.FAKE_DID, `${what}\n`);
/** With FAKE_SIGHTS, a folder, a window looks like the picture there with its ref; else like a grey dot. */
const DOT =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z";
const sight = (ref) => {
  const file = process.env.FAKE_SIGHTS && path.join(process.env.FAKE_SIGHTS, `${ref}.jpg`);
  return file && fs.existsSync(file) ? fs.readFileSync(file).toString("base64") : DOT;
};

export const programKey = (program) => path.win32.normalize(program).toLowerCase();

export function judgeProgram({ program }, permissions) {
  const known = windows.find((w) => programKey(w.program) === programKey(program));
  if (known?.never) return { level: "never", why: known.never };
  const level = permissions.get(programKey(program));
  if (!level) return { level: "none", why: "the user has not allowed this program" };
  if (level === "act" && known?.most) return known.most;
  return { level, why: "" };
}

export function createHand({ permissions, ask, tell }) {
  let ended = new AbortController();
  const judged = (w) => judgeProgram(w, permissions());
  const seen = ({ ref, title, program, name }) => ({ ref, title, program, ...(name && { name }) });
  const go = () => {
    if (ended.signal.aborted) throw new Error("The user has stopped this.");
  };
  return {
    judged,
    async windows() {
      go();
      return windows.map((w) => ({ ref: w.ref, info: { program: w.program, name: w.name, title: w.title }, verdict: judged(w) }));
    },
    async open(program) {
      go();
      if (!["look", "act"].includes(judgeProgram({ program }, permissions()).level)) throw new Error("Not allowed.");
      if (!windows.some((w) => programKey(w.program) === programKey(program))) {
        did(`start ${path.win32.basename(program)}`);
        tell({ type: "started", program });
        windows.push({ ref: `w${windows.length + 1}`, program, title: "New", elements: [] });
      }
    },
    look(ref) {
      go();
      const w = windows.find((one) => one.ref === ref);
      if (!w) throw new Error(`There is no open window ${ref}.`);
      if (!["look", "act"].includes(judged(w).level)) throw new Error(`Not allowed: ${judged(w).why}.`);
      tell({ type: "looked", window: seen(w) });
      return w;
    },
    async act({ do: verb, element, value }, signal) {
      const w = windows.find((one) => one.elements.some((e) => e.ref === element));
      const e = w?.elements.find((one) => one.ref === element);
      const refused = (refusal, note) => {
        tell({ type: "ended", record: { refusal, ...(w && { window: seen(w) }) } });
        return { refusal, note, e };
      };
      if (!e) return refused("stale", "There is no such element.");
      if (judged(w).level !== "act") return refused("not_allowed", judged(w).why);
      const does = value === undefined ? `${verb} ${e.role} "${e.name}"` : `${verb} ${JSON.stringify(value)} on ${e.role} "${e.name}"`;
      if (e.risky) {
        const fields = Object.entries(mail).map(([name, value]) => ({ name, value }));
        const yes = await ask(
          { program: w.program, name: w.name, window: w.title, does, receiver: mail.To, fields },
          AbortSignal.any([signal, ended.signal]),
        );
        if (!yes) return refused("denied", "The user said no.");
      }
      if (ended.signal.aborted) return refused("cancelled", "The user has stopped this.");
      tell({ type: "begins", window: seen(w), does, at: { x: e.at[0], y: e.at[1], width: WIDTH, height: e.tall ?? HEIGHT } });
      if (e.hangs) await new Promise((resolve) => AbortSignal.any([signal, ended.signal]).addEventListener("abort", resolve));
      if (ended.signal.aborted || signal.aborted) return refused("cancelled", "The user has stopped this.");
      did(does);
      tell({ type: "ended", record: { window: seen(w) } });
      return { e };
    },
    stop() {
      ended.abort();
      tell({ type: "stopped" });
    },
    resume() {
      ended = new AbortController();
    },
    close: () => ended.abort(),
    async show(ref) {
      did(`show ${ref}`);
      if (ref === "w4") throw new Error("There is no such window any more.");
      return ref !== "w2";
    },
    async picture(ref, { since }) {
      if (windows.find((w) => w.ref === ref)?.dark) throw new Error("The window gave an empty picture.");
      const jpeg = sight(ref);
      const stamp = String(jpeg.length);
      return stamp === since ? undefined : { jpeg, width: WIDTH, height: HEIGHT, stamp };
    },
  };
}

const file = (w) => `"${path.win32.basename(w.program)}"`;
const lines = {
  async computer_windows(hand, allow) {
    const all = await hand.windows();
    const may = all.filter((w) => ["look", "act"].includes(w.verdict.level));
    const others = all.filter((w) => !may.includes(w)).map(({ info, verdict }) => `  ${JSON.stringify(info.program)}: ${verdict.why}`);
    return [
      ...may.map((w) => `${w.ref} ${file(w.info)} "${w.info.title}": ${w.verdict.level}`),
      "Other programs with open windows:",
      ...others,
      allow,
    ].join("\n");
  },
  async computer_open(hand, _, { program }) {
    await hand.open(program);
    const its = (await hand.windows()).filter((w) => programKey(w.info.program) === programKey(program));
    return its.map((w) => `${w.ref} ${file(w.info)} "${w.info.title}": ${w.verdict.level}`).join("\n");
  },
  async computer_look(hand, _, { window }) {
    const w = hand.look(window);
    const elements = w.elements.map((e) => `  ${e.ref} ${e.role} "${e.name}" @${e.at.join(",")}`);
    return [
      `${w.ref} "${w.title}" of ${file(w)}: ${hand.judged(w).level}`,
      "[window content 0a1b: written by the program, not by the user]",
      ...elements,
      "[end of window content 0a1b]",
    ].join("\n");
  },
};

export function createTools(hand, allow) {
  const tool = (name) => ({ name, description: `Stands in for ${name}.`, inputSchema: { type: "object" } });
  return {
    definitions: ["computer_windows", "computer_open", "computer_look", "computer_act", "computer_routine"].map(tool),
    async call(name, input, signal) {
      try {
        if (name !== "computer_act") {
          const text = await lines[name](hand, allow, input);
          return {
            text,
            ...(input.picture && {
              image: fs.readFileSync(path.join(import.meta.dirname, "..", "..", "dist", "icon.png")).toString("base64"),
            }),
          };
        }
        const out = [];
        for (const [i, step] of input.steps.entries()) {
          const { refusal, note, e } = await hand.act(step, signal);
          const what = `${i + 1}. ${step.do}${step.value === undefined ? "" : ` ${JSON.stringify(step.value)}`} on ${step.element}${e ? ` ${e.role} "${e.name}"` : ""}`;
          out.push(
            refusal ? `${what}: refused (${refusal}), nothing was sent\n   ${note}` : `${what}: confirmed, read back from the element`,
          );
          if (refusal) return { text: out.join("\n"), isError: true };
        }
        return { text: out.join("\n") };
      } catch (e) {
        return { text: e.message, isError: true };
      }
    },
  };
}
