// The shells behind the terminals of the window: one for a task, in the folder of its project.
import fs from "node:fs";
import path from "node:path";
import { type IPty, spawn } from "node-pty";
import type { ShellNews } from "../shared/bridge.ts";

type Env = Record<string, string | undefined>;

/** The shell to start: the newer PowerShell where there is one on Windows, the user's own elsewhere. */
export function shellOf(platform: string, env: Env, exists: (file: string) => boolean = fs.existsSync): { file: string; args: string[] } {
  if (env.PURE_STUDIO_SHELL) return { file: env.PURE_STUDIO_SHELL, args: [] };
  if (platform !== "win32") return { file: env.SHELL || "/bin/sh", args: ["-l"] };
  // Windows does not care how the name of a variable is written.
  const dirs = Object.entries(env).find(([k]) => k.toLowerCase() === "path")?.[1] ?? "";
  const newer = dirs
    .split(";")
    .filter(Boolean)
    .map((d) => path.win32.join(d, "pwsh.exe"))
    .find(exists);
  return { file: newer ?? "powershell.exe", args: ["-NoLogo"] };
}

/** The user's environment, without what is only meant for this app. */
export function shellEnv(env: Env): Record<string, string> {
  const own = Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && !/^(ELECTRON_|PURE_STUDIO_)/i.test(e[0]));
  return { ...Object.fromEntries(own), COLORTERM: "truecolor", TERM_PROGRAM: "PureStudio" };
}

/** Output waits this long for more, so that a flood is not a message per line. */
const GATHER_MS = 8;
/** Characters the window has not drawn yet: above the first number the shell has to wait, below the second it goes on. */
const [FULL, ROOM] = [200_000, 50_000];

interface Shell {
  pty: IPty;
  text: string;
  timer?: NodeJS.Timeout;
  undrawn: number;
  waits: boolean;
}

export class Shells {
  readonly #open = new Map<string, Shell>();

  readonly #tell: (news: ShellNews) => void;
  readonly #env: Env;
  readonly #start: typeof spawn;

  constructor(tell: (news: ShellNews) => void, env: Env = process.env, start: typeof spawn = spawn) {
    this.#tell = tell;
    this.#env = env;
    this.#start = start;
  }

  /** Start a shell for a task; one that it has goes. Throws when it can't start. */
  open(id: string, cwd: string, cols: number, rows: number): void {
    this.close(id);
    const { file, args } = shellOf(process.platform, this.#env);
    const pty = this.#start(file, args, {
      name: "xterm-256color",
      cwd,
      cols,
      rows,
      env: shellEnv(this.#env),
      // The console that comes with node-pty: the one of Windows can leave programs behind when it is closed.
      useConptyDll: process.platform === "win32",
    });
    const shell: Shell = { pty, text: "", undrawn: 0, waits: false };
    this.#open.set(id, shell);
    const flush = () => {
      clearTimeout(shell.timer);
      shell.timer = undefined;
      if (!shell.text || this.#open.get(id) !== shell) return;
      this.#tell({ task: id, text: shell.text });
      shell.undrawn += shell.text.length;
      shell.text = "";
      if (shell.undrawn > FULL && !shell.waits) {
        shell.waits = true;
        pty.pause();
      }
    };
    pty.onData((text) => {
      shell.text += text;
      shell.timer ??= setTimeout(flush, GATHER_MS);
    });
    pty.onExit(() => {
      flush();
      if (this.#open.get(id) !== shell) return;
      this.#open.delete(id);
      this.#tell({ task: id, ended: true });
    });
  }

  write(id: string, text: string): void {
    this.#open.get(id)?.pty.write(text);
  }

  size(id: string, cols: number, rows: number): void {
    this.#open.get(id)?.pty.resize(cols, rows);
  }

  /** The window has drawn so many characters. */
  drawn(id: string, count: number): void {
    const shell = this.#open.get(id);
    if (!shell) return;
    shell.undrawn = Math.max(0, shell.undrawn - count);
    if (!shell.waits || shell.undrawn > ROOM) return;
    shell.waits = false;
    shell.pty.resume();
  }

  /** End a shell with what runs in it. */
  close(id: string): void {
    const shell = this.#open.get(id);
    if (!shell) return;
    this.#open.delete(id);
    clearTimeout(shell.timer);
    shell.pty.kill();
    this.#tell({ task: id, ended: true });
  }

  closeAll(): void {
    for (const id of [...this.#open.keys()]) this.close(id);
  }
}
