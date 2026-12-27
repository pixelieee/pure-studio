// Bringing in skills: those that other agents of this computer have, or that are in a folder the user picks. What is found is
// shown first; only what the user then chooses is copied to the agent's own folder, and nothing there is written over.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FoundSkill, SkillSource } from "../shared/bridge.ts";
import { headOf } from "../shared/skill-head.ts";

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

/** Folders below the one looked at, skills of one source, and files and bytes of one skill: more is not a folder of skills. */
const DEEP = 4;
const MOST = 200;
const FILES = 500;
const BYTES = 20_000_000;
/** Of the instructions that are shown, in characters. */
const SHOWN = 60_000;

const entries = (dir: string): fs.Dirent[] => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
};
const isFile = (file: string) => !!fs.statSync(file, { throwIfNoEntry: false })?.isFile();

/** The folders with a SKILL.md. Agents link to skills that they share, so a link at the top is followed, once. */
function skillsIn(dir: string, deep = DEEP): string[] {
  if (isFile(path.join(dir, "SKILL.md"))) return [dir];
  if (!deep) return [];
  return entries(dir)
    .filter((e) => !e.name.startsWith(".") && e.name !== "node_modules")
    .filter(
      (e) =>
        e.isDirectory() ||
        (e.isSymbolicLink() && deep === DEEP && fs.statSync(path.join(dir, e.name), { throwIfNoEntry: false })?.isDirectory()),
    )
    .flatMap((e) => skillsIn(path.join(dir, e.name), deep - 1))
    .slice(0, MOST);
}

/** The files of a skill, by their paths in it. Links in it are left out: what they lead to is not the skill's. */
function filesOf(dir: string, below = ""): { file: string; size: number }[] {
  const all: { file: string; size: number }[] = [];
  for (const e of entries(path.join(dir, below))) {
    const file = path.join(below, e.name);
    if (e.name === ".git" || e.name === "node_modules") continue;
    if (e.isDirectory()) all.push(...filesOf(dir, file));
    else if (e.isFile()) all.push({ file, size: fs.statSync(path.join(dir, file)).size });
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
  sources(): SkillSource[] {
    return this.places().map(({ name, dir }) => ({ name, count: skillsIn(dir).length }));
  }

  private places(): { name: string; dir: string }[] {
    return PLACES.map(([name, dir]) => ({ name, dir: path.join(this.home, dir) })).filter(({ dir }) => skillsIn(dir).length > 0);
  }

  /** Look at those of an agent, by its place in sources(), or, without one, in the folder that `ask` gets; null for none. */
  async find(source: unknown, ask: () => Promise<string | undefined>): Promise<FoundSkill[] | null> {
    const dir = source === undefined ? await ask() : this.places()[Number(source)]?.dir;
    if (dir) return this.in(dir);
    if (source === undefined) return null;
    throw new Error("expected an agent");
  }

  /** Look at those in a folder, which can be one skill itself. */
  in(dir: string): FoundSkill[] {
    // To where a link leads, so that what is shown is what is copied.
    this.held = skillsIn(dir).flatMap((d) => {
      try {
        return [fs.realpathSync(d)];
      } catch {
        return [];
      }
    });
    return this.held.map((d) => {
      const written = fs.readFileSync(path.join(d, "SKILL.md"), "utf8");
      const { name, description } = headOf(written);
      const files = filesOf(d);
      return {
        name: name || path.basename(d),
        description,
        text: written.slice(0, SHOWN),
        files: files.map((f) => f.file.replaceAll("\\", "/")),
        there: fs.existsSync(this.target(d)),
        big: files.length > FILES || files.reduce((n, f) => n + f.size, 0) > BYTES,
      };
    });
  }

  private readonly target = (dir: string) => path.join(this.own, path.basename(dir));

  /** Copy these, by their places in what was found. Returns how many; one that is there already is left as it is. */
  bring(chosen: readonly number[]): number {
    let n = 0;
    for (const dir of new Set(chosen.flatMap((i) => this.held[i] ?? []))) {
      const target = this.target(dir);
      const files = filesOf(dir);
      if (fs.existsSync(target) || files.length > FILES || files.reduce((sum, f) => sum + f.size, 0) > BYTES) continue;
      // Beside it and then in its place at once: the agent never sees half a skill.
      const half = path.join(this.own, `.${path.basename(dir)}-${process.pid}`);
      try {
        for (const { file } of files) {
          fs.mkdirSync(path.dirname(path.join(half, file)), { recursive: true });
          fs.copyFileSync(path.join(dir, file), path.join(half, file), fs.constants.COPYFILE_EXCL);
        }
        fs.renameSync(half, target);
        n++;
      } finally {
        fs.rmSync(half, { recursive: true, force: true });
      }
    }
    return n;
  }
}
