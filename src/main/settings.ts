// The app's own settings file: read with every field checked, written whole and then swapped in.
import fs from "node:fs";
import path from "node:path";
import type { Settings } from "../shared/bridge.ts";

const DEFAULTS: Settings = { projects: [], theme: "system", lang: "system", archived: [] };

/** Settings from anything: a file on disk or a message from the window. Wrong fields get their default. */
export function checkSettings(v: unknown): Settings {
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const one = <T extends string>(value: unknown, of: readonly T[], or: T): T => (of.includes(value as T) ? (value as T) : or);
  return {
    projects: Array.isArray(o.projects)
      ? [...new Set(o.projects.filter((p): p is string => typeof p === "string" && path.isAbsolute(p)))]
      : [],
    theme: one(o.theme, ["system", "light", "dark"], DEFAULTS.theme),
    lang: one(o.lang, ["system", "zh", "en"], DEFAULTS.lang),
    archived: Array.isArray(o.archived) ? [...new Set(o.archived.filter((s): s is string => typeof s === "string"))] : [],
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
