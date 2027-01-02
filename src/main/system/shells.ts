// The shells behind the terminals of the window, each under the name that the window gives it.
import fs from "node:fs";
import path from "node:path";
import { type IPty, spawn } from "node-pty";
import type { ShellNews } from "../../shared/bridge.ts";

type Env = Record<string, string | undefined>;

export interface ShellKind {
  id: string;
  name: string;
  file: string;
  args: string[];
}

/** What a system other than Windows says a user can have for a shell. */
const LISTED = "/etc/shells";
/** Of those the ones people type in. A system lists more that are there for its scripts. */
const TYPED_IN = ["zsh", "bash", "fish", "nu", "pwsh"];

const listed = (): string => {
  try {
    return fs.readFileSync(LISTED, "utf8");
  } catch {
    return ""; // not every system has the list
  }
};

/** The user's own shell first, then one of each other kind. */
function elsewhere(own: string, list: string, exists: (file: string) => boolean): ShellKind[] {
  const named = new Map([[path.posix.basename(own), own]]);
  for (const file of list.split("\n").map((l) => l.trim())) {
    const name = path.posix.basename(file);
    if (file.startsWith("/") && TYPED_IN.includes(name) && !named.has(name) && exists(file)) named.set(name, file);
  }
  return [...named].map(([name, file]) => ({ id: file, name, file, args: ["-l"] }));
}

/** The shells there are, the preferred one first: the newer PowerShell on Windows, the user's own elsewhere. */
export function shellsOf(
  platform: string,
  env: Env,
  exists: (file: string) => boolean = fs.existsSync,
  list: () => string = listed,
): ShellKind[] {
  if (env.PURE_STUDIO_SHELL) return [{ id: "test", name: "test", file: env.PURE_STUDIO_SHELL, args: [] }];
  if (platform !== "win32") return elsewhere(env.SHELL || "/bin/sh", list(), exists);
  // Windows does not care how the name of a variable is written.
  const get = (name: string) => Object.entries(env).find(([k]) => k.toLowerCase() === name)?.[1] ?? "";
  const system = path.win32.join(get("systemroot") || "C:\\Windows", "System32");
  const dirs = get("path").split(";").filter(path.win32.isAbsolute);
  const newer = dirs.map((d) => path.win32.join(d, "pwsh.exe")).find(exists);
  // Not any bash.exe: the one of the system starts Linux.
  const bash = [
    ...dirs.filter((d) => /\\git\\cmd\\?$/i.test(d)).map((d) => path.win32.join(d, "..", "bin", "bash.exe")),
    path.win32.join(get("programfiles") || "C:\\Program Files", "Git", "bin", "bash.exe"),
  ].find(exists);
  return [
    ...(newer ? [{ id: "pwsh", name: "PowerShell 7", file: newer, args: ["-NoLogo"] }] : []),
    {
      id: "powershell",
      name: "Windows PowerShell",
      file: path.win32.join(system, "WindowsPowerShell\\v1.0\\powershell.exe"),
      args: ["-NoLogo"],
    },
    ...(bash ? [{ id: "bash", name: "Git Bash", file: bash, args: ["--login", "-i"] }] : []),
    { id: "cmd", name: "CMD", file: get("comspec") || path.win32.join(system, "cmd.exe"), args: [] },
  ];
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
  /** The program in front in it, as last told. */
  runs: string;
}

export class Shells {
  readonly #open = new Map<string, Shell>();

  readonly #tell: (news: ShellNews) => void;
  readonly #wanted: () => string;
  readonly #env: Env;
  readonly #start: typeof spawn;
  readonly #platform: string;

  /** `wanted`: the id of the shell to start; one that is not there gives way to the first. */
  constructor(
    tell: (news: ShellNews) => void,
    wanted: () => string,
    env: Env = process.env,
    start: typeof spawn = spawn,
    platform: string = process.platform,
  ) {
    this.#tell = tell;
    this.#wanted = wanted;
    this.#env = env;
    this.#start = start;
    this.#platform = platform;
  }

  /** Start a shell; one that has this name goes. Throws when it can't start. */
  open(id: string, cwd: string, cols: number, rows: number): void {
    this.#end(id);
    const all = shellsOf(this.#platform, this.#env);
    const { file, args } = all.find((s) => s.id === this.#wanted()) ?? all[0]!;
    const pty = this.#start(file, args, {
      name: "xterm-256color",
      cwd,
      cols,
      rows,
      env: shellEnv(this.#env),
      // The console that comes with node-pty: the one of Windows can leave programs behind when it is closed.
      useConptyDll: this.#platform === "win32",
    });
    const shell: Shell = { pty, text: "", undrawn: 0, waits: false, runs: "" };
    this.#open.set(id, shell);
    const flush = () => {
      clearTimeout(shell.timer);
      shell.timer = undefined;
      if (!shell.text || this.#open.get(id) !== shell) return;
      // Asked only when it writes: a command that starts is written on the screen, and one that ends leaves a prompt.
      const runs = this.#platform === "win32" ? "" : path.posix.basename(pty.process).replace(/^-/, "");
      this.#tell({ shell: id, text: shell.text, ...(runs !== shell.runs && { runs }) });
      shell.runs = runs;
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
      this.#tell({ shell: id, ended: "itself" });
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

  /** End a shell with what runs in it. The window hears of it also when it had ended before. */
  close(id: string): void {
    this.#end(id);
    this.#tell({ shell: id, ended: "closed" });
  }

  #end(id: string): void {
    const shell = this.#open.get(id);
    if (!shell) return;
    this.#open.delete(id);
    clearTimeout(shell.timer);
    shell.pty.kill();
  }

  closeAll(): void {
    for (const id of [...this.#open.keys()]) this.close(id);
  }
}
