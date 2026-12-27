// Asks a maker's program something that it answers and ends: its version, whether somebody is signed in.
import { type ChildProcess, spawn } from "node:child_process";
import type { Standing } from "../../shared/guests.ts";
import { kill, plain, type Start } from "../guests/program.ts";
import type { Maker } from "./records.ts";

/** What it printed, and how it ended: null when it was started in vain or took too long. */
export interface Said {
  code: number | null;
  text: string;
}

/** Longer than this it is not waited for, in ms: a large program takes its time when the computer is busy. */
const PATIENCE = 60_000;
/** More of its words are not needed. */
const MOST = 20_000;

/** Run it to its end. `began` gets the process, for who may want to end it. `within`: 0 for as long as it takes. */
export function run({ command, args, env }: Start, cwd: string, within = PATIENCE, began?: (child: ChildProcess) => void): Promise<Said> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    began?.(child);
    let text = "";
    const hear = (chunk: string) => {
      if (text.length < MOST) text += chunk;
    };
    child.stdout.setEncoding("utf8").on("data", hear);
    child.stderr.setEncoding("utf8").on("data", hear);
    const timer = within ? setTimeout(() => kill(child), within) : undefined;
    const end = (code: number | null) => {
      clearTimeout(timer);
      resolve({ code, text: plain(text) });
    };
    child.on("error", () => end(null));
    child.on("close", end);
  });
}

/** The version in what a program says of itself, such as "codex-cli 0.177.1". */
export const versionIn = ({ text }: Said): string => /\d+\.\d+\.\d+[\w.-]*/.exec(text)?.[0] ?? "";

/**
 * Whether somebody is signed in. What else the program prints, such as a mail address or a path, goes no further than
 * this. Null for an answer that is none.
 */
export function signedIn({ code, text }: Said, { count }: Maker["status"]): boolean | null {
  if (!count) return code === 0 ? true : code === 1 ? false : null;
  const n = code === 0 ? new RegExp(count).exec(text)?.[1] : undefined;
  return n === undefined ? null : Number(n) > 0;
}

export async function standingOf(maker: Maker, start: (args: string[]) => Start, cwd: string): Promise<Standing> {
  const version = versionIn(await run(start(maker.version), cwd));
  return { version, signedIn: signedIn(await run(start(maker.status.args), cwd), maker.status) };
}
