// The browsers of this computer, so that nobody has to know where one keeps its cookies: those that let the programs of
// their user read them, and those that do not. Of the latter only the program is looked for, never what it keeps.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { onPath } from "../system/find-program.ts";
import { profilesOf } from "./firefox-cookies.ts";

/** What the search looks at; tests give their own. */
export interface Around {
  platform: string;
  env: Record<string, string | undefined>;
  home: string;
  exists: (file: string) => boolean;
}

const here = (): Around => ({ platform: process.platform, env: process.env, home: os.homedir(), exists: fs.existsSync });

/** Where a program keeps things, by system: below the folder that each system has for that. */
interface Places {
  win32?: string;
  darwin?: string;
  linux?: string;
}

/** Firefox and those made from it: their folders have the same shape. */
const OPEN: [name: string, home: Places][] = [
  ["Firefox", { win32: "Mozilla/Firefox", darwin: "Firefox", linux: ".mozilla/firefox" }],
  ["Zen", { win32: "zen", darwin: "zen", linux: ".zen" }],
  ["LibreWolf", { win32: "librewolf", darwin: "librewolf", linux: ".librewolf" }],
  ["Waterfox", { win32: "Waterfox", darwin: "Waterfox", linux: ".waterfox" }],
];

/** Those that keep their cookies to themselves: the program on Windows and Mac, and the commands on Linux. */
const CLOSED: [name: string, win32: string, darwin: string, linux: string[]][] = [
  ["Chrome", "Google/Chrome/Application/chrome.exe", "Google Chrome.app", ["google-chrome", "google-chrome-stable"]],
  ["Edge", "Microsoft/Edge/Application/msedge.exe", "Microsoft Edge.app", ["microsoft-edge", "microsoft-edge-stable"]],
  ["Brave", "BraveSoftware/Brave-Browser/Application/brave.exe", "Brave Browser.app", ["brave-browser", "brave"]],
  ["Safari", "", "Safari.app", []],
];

export interface Source {
  /** As the user knows it; with the profile where a browser has several. */
  name: string;
  dir: string;
}

/** The profiles that can be read, each browser's last used first. */
export function sources({ platform, env, home }: Around = here()): Source[] {
  const { join } = platform === "win32" ? path.win32 : path.posix;
  const base =
    platform === "win32"
      ? env.APPDATA || join(home, "AppData", "Roaming")
      : platform === "darwin"
        ? join(home, "Library", "Application Support")
        : home;
  return OPEN.flatMap(([name, places]) => {
    const at = places[platform as keyof Places] ?? places.linux!;
    const all = profilesOf(join(base, at));
    return all.map((p) => ({ name: all.length > 1 ? `${name} · ${p.name}` : name, dir: p.dir }));
  });
}

/** The names of the others that are installed. */
export function closed({ platform, env, home, exists }: Around = here()): string[] {
  const there = ([, win32, darwin, linux]: (typeof CLOSED)[number]): boolean => {
    if (platform === "win32")
      return !!win32 && [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].some((d) => d && exists(path.win32.join(d, win32)));
    if (platform === "darwin")
      return ["/Applications", path.posix.join(home, "Applications")].some((d) => exists(path.posix.join(d, darwin)));
    return linux.some((command) => onPath(command, platform, env, exists));
  };
  return CLOSED.filter(there).map(([name]) => name);
}
