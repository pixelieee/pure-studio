// Bringing in skills: those that other agents of this computer have, or that are in a folder the user picks. What is found is
// shown first; only what the user then chooses is copied to the agent's own folder, and nothing there is written over.
import { constants, type Dirent } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { FoundSkill, SkillSource } from "../../shared/bridge.ts";
import { headOf } from "../../shared/skill-head.ts";

/** Where other agents keep the skills of their user, below the home folder. What is in ~/.agents the agent reads itself. */
const PLACES: readonly [name: string, dir: string][] = [
  ["Claude Code", ".claude/skills"],
  ["Codex", ".codex/skills"],
  ["Antigravity", ".gemini/config/skills"],
  ["Gemini CLI", ".gemini/skills"],
  ["opencode", ".config/opencode/skills"],
  ["Cursor", ".cursor/skills"],
  ["Copilot", ".copilot/skills"],
];

/** Folders below the one looked at, skills of one source, folders looked into, and files and bytes of one skill: more is not a folder of skills. */
const DEEP = 4;
const MOST = 200;
const LOOKED = 5000;
const FILES = 500;
const BYTES = 20_000_000;
/** Of the instructions that are shown, in characters. */
const SHOWN = 60_000;

const entries = async (dir: string): Promise<Dirent[]> => {
  const all = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  return all.sort((a, b) => a.name.localeCompare(b.name));
};
const kindOf = async (file: string): Promise<"file" | "folder" | undefined> => {
  const stat = await fs.stat(file).catch(() => null);
  return stat?.isFile() ? "file" : stat?.isDirectory() ? "folder" : undefined;
};

/** The folders with a SKILL.md, those high up first. Agents link to skills that they share, so a link at the top is followed, once. */
async function skillsIn(dir: string): Promise<string[]> {
  const found: string[] = [];
  let looked = 0;
  let level = [dir];
  for (let deep = 0; deep <= DEEP && level.length; deep++) {
    const below: string[] = [];
    for (const at of level) {
      if (found.length >= MOST || ++looked > LOOKED) return found;
      if ((await kindOf(path.join(at, "SKILL.md"))) === "file") {
        found.push(at);
        continue;
      }
      if (deep === DEEP) continue;
      for (const e of await entries(at)) {
        if (e.name.startsWith(".") || e.name === "node_modules") continue;
        const to = path.join(at, e.name);
        if (e.isDirectory() || (!deep && e.isSymbolicLink() && (await kindOf(to)) === "folder")) below.push(to);
      }
    }
    level = below;
  }
  return found.sort((a, b) => a.localeCompare(b));
}

/** The files of a skill, by their paths in it. Links in it are left out: what they lead to is not the skill's. */
async function filesOf(dir: string, below = ""): Promise<{ file: string; size: number }[]> {
  const all: { file: string; size: number }[] = [];
  for (const e of await entries(path.join(dir, below))) {
    const file = path.join(below, e.name);
    if (e.name === ".git" || e.name === "node_modules") continue;
    if (e.isDirectory()) all.push(...(await filesOf(dir, file)));
    else if (e.isFile()) all.push({ file, size: (await fs.stat(path.join(dir, file))).size });
    if (all.length > FILES) break;
  }
  return all;
}

export class Skills {
  /** What was found last, in the order it was told: the window chooses by place, never by a path. */
  private held: string[] = [];
  private readonly own: string;
  private readonly home: string;

  /** `own`: where the agent's skills are. `home`: the user's folder; tests give their own. */
  constructor(own: string, home = os.homedir()) {
    this.own = own;
    this.home = home;
  }

  /** The agents that have any, and how many. */
  async sources(): Promise<SkillSource[]> {
    return (await this.places()).map(({ name, count }) => ({ name, count }));
  }

  private async places(): Promise<{ name: string; dir: string; count: number }[]> {
    const all = PLACES.map(async ([name, below]) => {
      const dir = path.join(this.home, below);
      return { name, dir, count: (await skillsIn(dir)).length };
    });
    return (await Promise.all(all)).filter((p) => p.count > 0);
  }

  /** Look at those of an agent, by its place in sources(), or, without one, in the folder that `ask` gets; null for none. */
  async find(source: unknown, ask: () => Promise<string | undefined>): Promise<FoundSkill[] | null> {
    const dir = source === undefined ? await ask() : (await this.places())[Number(source)]?.dir;
    if (dir) return this.in(dir);
    if (source === undefined) return null;
    throw new Error("expected an agent");
  }

  /** Look at those in a folder, which can be one skill itself. */
  async in(dir: string): Promise<FoundSkill[]> {
    // The agent goes by the name in a skill, whatever its folder is called.
    const mine = new Set<string>();
    for (const d of await skillsIn(this.own)) for (const n of [path.basename(d), (await this.read(d)).name]) mine.add(n.toLowerCase());
    this.held = [];
    const names = new Set<string>();
    const all: FoundSkill[] = [];
    for (const at of await skillsIn(dir)) {
      // To where a link leads, so that what is shown is what is copied.
      const d = await fs.realpath(at).catch(() => "");
      const written = d && (await fs.readFile(path.join(d, "SKILL.md"), "utf8").catch(() => null));
      if (!d || written === null) continue;
      const { name, description } = headOf(written);
      const files = await filesOf(d);
      const both = [path.basename(d), name || path.basename(d)].map((n) => n.toLowerCase());
      this.held.push(d);
      all.push({
        name: name || path.basename(d),
        description,
        text: written.slice(0, SHOWN),
        files: files.map((f) => f.file.replaceAll("\\", "/")),
        there: both.some((n) => mine.has(n)),
        twin: both.some((n) => names.has(n)),
        big: files.length > FILES || files.reduce((n, f) => n + f.size, 0) > BYTES,
      });
      for (const n of both) names.add(n);
    }
    return all;
  }

  private async read(dir: string): Promise<{ name: string }> {
    return headOf(await fs.readFile(path.join(dir, "SKILL.md"), "utf8").catch(() => ""));
  }

  /** Copy these, by their places in what was found. Returns how many; one that is there already is left as it is. */
  async bring(chosen: readonly number[]): Promise<number> {
    let n = 0;
    for (const dir of new Set(chosen.flatMap((i) => this.held[i] ?? []))) {
      const target = path.join(this.own, path.basename(dir));
      const files = await filesOf(dir);
      if ((await kindOf(target)) || files.length > FILES || files.reduce((sum, f) => sum + f.size, 0) > BYTES) continue;
      // Beside it and then in its place at once: the agent never sees half a skill.
      const half = path.join(this.own, `.${path.basename(dir)}-${process.pid}`);
      try {
        for (const { file } of files) {
          await fs.mkdir(path.dirname(path.join(half, file)), { recursive: true });
          await fs.copyFile(path.join(dir, file), path.join(half, file), constants.COPYFILE_EXCL);
        }
        await fs.rename(half, target);
        n++;
      } finally {
        await fs.rm(half, { recursive: true, force: true });
      }
    }
    return n;
  }
}
