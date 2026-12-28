// The app's own settings file: read with every field checked, written whole and then swapped in.
import fs from "node:fs";
import path from "node:path";
import { CODE_SIZES, type Settings, SIDE, SIZES } from "../shared/bridge.ts";
import type { Effort } from "../shared/protocol.ts";

const DEFAULTS: Settings = {
  projects: [],
  last: "",
  folded: [],
  sideBy: "project",
  theme: "system",
  lang: "system",
  archived: [],
  pinned: [],
  size: 1,
  codeFont: "",
  codeSize: 12.5,
  codeColours: "",
  nightColours: "",
  keys: {},
  models: [],
  sideWidth: SIDE.usual,
  sideOpen: true,
  notify: { waiting: true, over: true },
  mode: "ask",
  browse: true,
  enter: "send",
  meanwhile: "answer",
  unfold: false,
  awake: false,
  pane: 0,
  shell: "",
  guest: "",
  voice: "",
  hints: { tidy: true, long: true },
  waved: { tidy: 0, long: 0 },
  hinted: [],
};
/** No screen is wider. */
const WIDEST = 10_000;
/** Of the sessions that had a hint, the latest are remembered. */
const HINTED = 500;

/** One of several switches that were a single one before. */
const wants = (all: unknown, about: string): boolean =>
  typeof all === "object" && all !== null ? (all as Record<string, unknown>)[about] !== false : all !== false;

const times = (all: unknown, about: string): number => {
  const n = typeof all === "object" && all !== null ? (all as Record<string, unknown>)[about] : 0;
  return Number.isSafeInteger(n) && (n as number) > 0 ? (n as number) : 0;
};

const keysOf = (all: unknown): Settings["keys"] =>
  typeof all === "object" && all !== null
    ? Object.fromEntries(
        Object.entries(all).filter(([id, chord]) => /^[a-z-]{1,30}$/.test(id) && typeof chord === "string" && chord.length < 120),
      )
    : {};

/** So many models are remembered. */
const MODELS = 5;
const LEVELS: readonly unknown[] = ["minimal", "low", "medium", "high", "xhigh", "max"] satisfies Effort[];

const modelsOf = (all: unknown): Settings["models"] =>
  (Array.isArray(all) ? all : [])
    .filter((m) => typeof m?.model === "string" && /^[^/]+\/\S+$/.test(m.model))
    .slice(0, MODELS)
    .map(({ model, effort }) => ({ model, ...(LEVELS.includes(effort) && { effort }) }));

const paletteIn = (v: unknown): string => (typeof v === "string" && /^[a-z]{1,20}$/.test(v) ? v : "");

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
    sideBy: one(o.sideBy, ["project", "time"], DEFAULTS.sideBy),
    theme: one(o.theme, ["system", "light", "dark"], DEFAULTS.theme),
    lang: one(o.lang, ["system", "zh", "en"], DEFAULTS.lang),
    archived: ids(o.archived),
    pinned: ids(o.pinned),
    size: one(o.size, SIZES, DEFAULTS.size),
    codeSize: one(o.codeSize, CODE_SIZES, DEFAULTS.codeSize),
    codeColours: paletteIn(o.codeColours),
    // One was for both once.
    nightColours: paletteIn(o.nightColours ?? o.codeColours),
    codeFont: typeof o.codeFont === "string" ? o.codeFont.slice(0, 100) : DEFAULTS.codeFont,
    keys: keysOf(o.keys),
    models: modelsOf(o.models),
    sideWidth: Number.isInteger(width) && width >= SIDE.least && width <= SIDE.most ? width : DEFAULTS.sideWidth,
    sideOpen: o.sideOpen !== false,
    notify: { waiting: wants(o.notify, "waiting"), over: wants(o.notify, "over") },
    mode: one(o.mode, ["ask", "accept-edits", "plan", "auto"], DEFAULTS.mode),
    browse: o.browse !== false,
    enter: one(o.enter, ["send", "line"], DEFAULTS.enter),
    meanwhile: one(o.meanwhile, ["answer", "queue"], DEFAULTS.meanwhile),
    unfold: o.unfold === true,
    awake: o.awake === true,
    pane: typeof o.pane === "number" && o.pane > 0 && o.pane < WIDEST ? Math.round(o.pane) : DEFAULTS.pane,
    shell: typeof o.shell === "string" ? o.shell : DEFAULTS.shell,
    guest: typeof o.guest === "string" && /^[a-z-]{1,30}$/.test(o.guest) ? o.guest : DEFAULTS.guest,
    voice: typeof o.voice === "string" && /^[^/]+\/\S+$/.test(o.voice) ? o.voice : DEFAULTS.voice,
    hints: { tidy: wants(o.hints, "tidy"), long: wants(o.hints, "long") },
    waved: { tidy: times(o.waved, "tidy"), long: times(o.waved, "long") },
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
