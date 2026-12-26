// The app's own settings file: read with every field checked, written whole and then swapped in.
import fs from "node:fs";
import path from "node:path";
import { type Settings, SIDE, SIZES } from "../shared/bridge.ts";

const DEFAULTS: Settings = {
  projects: [],
  last: "",
  folded: [],
  theme: "system",
  lang: "system",
  archived: [],
  pinned: [],
  size: 1,
  codeFont: "",
  sideWidth: SIDE.usual,
  sideOpen: true,
  notify: { waiting: true, over: true },
  mode: "ask",
  enter: "send",
  meanwhile: "answer",
  unfold: false,
  awake: false,
  pane: 0,
  shell: "",
  voice: "",
  hints: true,
  hinted: [],
};
/** No screen is wider. */
const WIDEST = 10_000;
/** Of the sessions that had a hint, the latest are remembered. */
const HINTED = 500;

const wants = (notify: unknown, about: string): boolean =>
  typeof notify === "object" && notify !== null ? (notify as Record<string, unknown>)[about] !== false : notify !== false;

/** Settings from anything: a file on disk or a message from the window. Wrong fields get their default. */
export function checkSettings(v: unknown): Settings {
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const one = <T>(value: unknown, of: readonly T[], or: T): T => (of.includes(value as T) ? (value as T) : or);
  const ids = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((s): s is string => typeof s === "string"))] : []);
  const width = o.sideWidth as number;
  return {
    projects: Array.isArray(o.projects)
      ? [...new Set(o.projects.filter((p): p is string => typeof p === "string" && path.isAbsolute(p)))]
      : [],
    last: typeof o.last === "string" ? o.last : DEFAULTS.last,
    folded: ids(o.folded),
    theme: one(o.theme, ["system", "light", "dark"], DEFAULTS.theme),
    lang: one(o.lang, ["system", "zh", "en"], DEFAULTS.lang),
    archived: ids(o.archived),
    pinned: ids(o.pinned),
    size: one(o.size, SIZES, DEFAULTS.size),
    codeFont: typeof o.codeFont === "string" ? o.codeFont.slice(0, 100) : DEFAULTS.codeFont,
    sideWidth: Number.isInteger(width) && width >= SIDE.least && width <= SIDE.most ? width : DEFAULTS.sideWidth,
    sideOpen: o.sideOpen !== false,
    // It was one switch for both.
    notify: { waiting: wants(o.notify, "waiting"), over: wants(o.notify, "over") },
    mode: one(o.mode, ["ask", "accept-edits", "plan", "auto"], DEFAULTS.mode),
    enter: one(o.enter, ["send", "line"], DEFAULTS.enter),
    meanwhile: one(o.meanwhile, ["answer", "queue"], DEFAULTS.meanwhile),
    unfold: o.unfold === true,
    awake: o.awake === true,
    pane: typeof o.pane === "number" && o.pane > 0 && o.pane < WIDEST ? Math.round(o.pane) : DEFAULTS.pane,
    shell: typeof o.shell === "string" ? o.shell : DEFAULTS.shell,
    voice: typeof o.voice === "string" && /^[^/]+\/\S+$/.test(o.voice) ? o.voice : DEFAULTS.voice,
    hints: o.hints !== false,
    hinted: ids(o.hinted).slice(-HINTED),
  };
}

export function readSettings(file: string): Settings {
  try {
    return checkSettings(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return DEFAULTS; // no file yet, or a damaged one
  }
}

export function writeSettings(file: string, settings: Settings): void {
  const next = `${file}.new`;
  fs.writeFileSync(next, JSON.stringify(settings, null, 2));
  fs.renameSync(next, file);
}
