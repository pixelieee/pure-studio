// Finds the program of another maker on this computer, and how to start it without a shell.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { onPath } from "../programs.ts";
import type { Maker, Named } from "./records.ts";

type Env = Record<string, string | undefined>;

export interface Found {
  command: string;
  /** What stands before its own arguments: the script, for one that runs on Node. */
  args: string[];
}

/** What the search looks at; tests give their own. */
export interface Machine {
  platform: string;
  env: Env;
  home: string;
  exists: (file: string) => boolean;
  read: (file: string) => string;
}

export const here = (): Machine => ({
  platform: process.platform,
  env: process.env,
  home: os.homedir(),
  exists: fs.existsSync,
  read: (file) => fs.readFileSync(file, "utf8"),
});

/** Where people have programs that a window started from the desktop does not hear of. */
const USUAL = ["~/.local/bin", "/opt/homebrew/bin", "/usr/local/bin"];

/**
 * On Windows npm puts a script for the shell on PATH, which is not started here: what a shell makes of arguments is not
 * certain. The package beside it says which file is meant.
 */
function inPackage({ name, pack }: Named, { env, exists, read }: Machine): Found | null {
  const { delimiter, isAbsolute, join, dirname } = path.win32;
  const dirs = Object.entries(env).find(([k]) => k.toUpperCase() === "PATH")?.[1] ?? "";
  for (const dir of dirs.split(delimiter).map((d) => d.replace(/^"|"$/g, ""))) {
    if (!pack || !isAbsolute(dir) || !exists(join(dir, `${name}.cmd`))) continue;
    const about = join(dir, "node_modules", pack, "package.json");
    if (!exists(about)) continue;
    let bin: unknown;
    try {
      ({ bin } = JSON.parse(read(about)));
    } catch {
      continue;
    }
    const own = typeof bin === "string" ? bin : (bin as Record<string, unknown> | undefined)?.[name];
    if (typeof own !== "string") continue;
    const file = join(dirname(about), own);
    if (!exists(file)) continue;
    if (/\.exe$/i.test(file)) return { command: file, args: [] };
    const node = [join(dir, "node.exe")].find(exists) ?? onPath("node", "win32", env, exists);
    if (node) return { command: node, args: [file] };
  }
  return null;
}

export function findProgram(what: Named, machine: Machine, places: readonly string[] = []): Found | null {
  const { platform, env, home, exists } = machine;
  const win = platform === "win32";
  const known = onPath(what.name, platform, env, exists);
  if (known) return { command: known, args: [] };
  const { join } = win ? path.win32 : path.posix;
  for (const place of [...places, ...(win ? [] : USUAL)]) {
    const file = join(
      place.replace(/^~/, () => home),
      win ? `${what.name}.exe` : what.name,
    );
    if (exists(file)) return { command: file, args: [] };
  }
  return win ? inPackage(what, machine) : null;
}

/** A maker's programs: the one to sign in to, and the one that is talked to. Null where one is not there. */
export function programsOf(maker: Maker, machine: Machine): { own: Found | null; speaker: Found | null } {
  const own = findProgram(maker.program, machine, maker.places);
  return { own, speaker: maker.speaker ? findProgram(maker.speaker, machine) : own };
}

/**
 * Keys and tokens of the user's environment are no business of another maker's agent: it has its own sign-in. What this
 * app and Electron were started with is not either.
 */
const OWN = /KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|BASE_URL|^PURE_|^ELECTRON_/i;

export const cleanEnv = (env: Env): Record<string, string> =>
  Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && !OWN.test(e[0])));
