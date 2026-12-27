// A program that is talked to in lines: started without a shell, read line by line, ended by closing its input.
import { type ChildProcess, execFile, spawn } from "node:child_process";

/** How to start it: a program by its whole path, never a script for a shell. */
export interface Start {
  command: string;
  args: string[];
  env: Record<string, string | undefined>;
}

/** How long it may take to finish after its input closed, before it is killed. */
const GRACE = 5000;
/** The most text one line may hold; past it the program is stopped rather than filling memory. */
const MAX_LINE = 64 * 1024 * 1024;
/** Of what it wrote beside its lines, so much is kept to tell why it ended. */
const LAST_WORDS = 2000;

// biome-ignore lint/suspicious/noControlCharactersInRegex: that is what colours in a terminal are made of
const COLOURS = /\u001b\[[\d;?]*[A-Za-z]/g;
export const plain = (text: string): string => text.replace(COLOURS, "");

/** End a program of ours with all that it started. On Windows its own children would stay. */
export function kill(child: ChildProcess): void {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (process.platform === "win32") execFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true }, () => {});
  else child.kill();
}

export class Program {
  readonly #child: ChildProcess;
  readonly #gone: Promise<void>;
  #stopping = false;
  #rest = "";
  #errors = "";

  /** `onEnd` is called once, with why it ended: "" when it was asked to, or did so without a failure. */
  constructor({ command, args, env }: Start, cwd: string, onLine: (line: string) => void, onEnd: (why: string) => void) {
    const child = spawn(command, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.#child = child;
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      const lines = (this.#rest + chunk).split("\n");
      this.#rest = lines.pop()!;
      if (this.#rest.length > MAX_LINE) return void kill(child);
      for (const line of lines) if (line.trim()) onLine(line);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      this.#errors = (this.#errors + chunk).slice(-LAST_WORDS);
    });
    child.stdin.on("error", () => {}); // it ended while we wrote; "close" tells
    this.#gone = new Promise((resolve) => {
      let ended = false;
      const end = (why: string) => {
        if (ended) return;
        ended = true;
        onEnd(why);
        resolve();
      };
      child.on("error", (e) => end(e.message));
      child.on("close", (code) => end(this.#stopping || !code ? "" : plain(this.#errors).trim() || `it ended with status ${code}`));
    });
  }

  write(line: string): void {
    this.#child.stdin!.write(line);
  }

  async stop(): Promise<void> {
    this.#stopping = true;
    this.#child.stdin!.end();
    const timer = setTimeout(() => kill(this.#child), GRACE);
    await this.#gone;
    clearTimeout(timer);
  }
}
