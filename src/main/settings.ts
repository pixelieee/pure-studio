// The app's own settings file: read with every field checked, written whole and then swapped in.
import fs from "node:fs";
import path from "node:path";
import type { Settings } from "../shared/bridge.ts";

const DEFAULTS: Settings = {
  projects: [],
  theme: "system",
  lang: "system",
  archived: [],
  pinned: [],
  notify: true,
  hints: true,
  hinted: [],
};
/** Of the sessions that had a hint, the latest are remembered. */
const HINTED = 500;

/** Settings from anything: a file on disk or a message from the window. Wrong fields get their default. */
export function checkSettings(v: unknown): Settings {
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const one = <T extends string>(value: unknown, of: readonly T[], or: T): T => (of.includes(value as T) ? (value as T) : or);
  const ids = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((s): s is string => typeof s === "string"))] : []);
  return {
    projects: Array.isArray(o.projects)
      ? [...new Set(o.projects.filter((p): p is string => typeof p === "string" && path.isAbsolute(p)))]
      : [],
    theme: one(o.theme, ["system", "light", "dark"], DEFAULTS.theme),
    lang: one(o.lang, ["system", "zh", "en"], DEFAULTS.lang),
    archived: ids(o.archived),
    pinned: ids(o.pinned),
    notify: o.notify !== false,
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
