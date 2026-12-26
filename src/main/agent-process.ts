// One `pure --rpc` process: starts it, splits its output into lines, matches replies to requests, ends it.
import { type ChildProcess, spawn } from "node:child_process";
import { type AgentLine, parseLine } from "../shared/protocol.ts";

/** How long a process may take to finish after its input closed, before it is killed. */
const GRACE = 5000;
/** The most text one line may hold; past it the process is stopped rather than filling memory. */
const MAX_LINE = 64 * 1024 * 1024;

export interface Launch {
  command: string;
  args: string[];
  env: Record<string, string | undefined>;
}

export class AgentProcess {
  private readonly child: ChildProcess;
  private readonly waiting = new Map<number, { resolve: (body: Record<string, unknown>) => void; reject: (e: Error) => void }>();
  private readonly gone: Promise<void>;
  private nextReq = 1;
  private buffer = "";
  private errors = "";

  /** `onLine` gets every line that is not a reply to ask(); `onEnd` one call with why it ended ("" when it was asked to). */
  constructor(launch: Launch, cwd: string, onLine: (line: AgentLine) => void, onEnd: (why: string) => void) {
    this.child = spawn(launch.command, launch.args, { cwd, env: launch.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.child.stdout!.setEncoding("utf8").on("data", (chunk: string) => {
      const parts = (this.buffer + chunk).split("\n");
      this.buffer = parts.pop()!;
      if (this.buffer.length > MAX_LINE) return void this.child.kill();
      for (const part of parts) {
        const line = parseLine(part);
        if (line && !this.settle(line)) onLine(line);
      }
    });
    // Kept for the reason shown when it ends by itself; only the last part, it can be long.
    this.child.stderr!.setEncoding("utf8").on("data", (chunk: string) => {
      this.errors = (this.errors + chunk).slice(-2000);
    });
    this.child.stdin!.on("error", () => {}); // it ended while we wrote; "close" tells
    this.gone = new Promise((resolve) => {
      let ended = false;
      const end = (why: string) => {
        if (ended) return;
        ended = true;
        for (const w of this.waiting.values()) w.reject(new Error(why || "stopped"));
        this.waiting.clear();
        onEnd(why);
        resolve();
      };
      this.child.on("error", (e) => end(e.message));
      this.child.on("close", (code) => end(code ? this.errors.trim() || `pure ended with status ${code}` : ""));
    });
  }

  send(message: Record<string, unknown>): void {
    this.child.stdin!.write(`${JSON.stringify(message)}\n`);
  }

  ask(message: Record<string, unknown>): Promise<Record<string, unknown>> {
    const req = this.nextReq++;
    return new Promise((resolve, reject) => {
      if (this.child.exitCode !== null) return reject(new Error("stopped"));
      this.waiting.set(req, { resolve, reject });
      this.send({ ...message, req });
    });
  }

  /** Close its input, which saves the session and ends it; kill it when that takes too long. */
  async stop(): Promise<void> {
    this.child.stdin!.end();
    const timer = setTimeout(() => this.child.kill(), GRACE);
    await this.gone;
    clearTimeout(timer);
  }

  private settle(line: AgentLine): boolean {
    if (line.kind !== "reply" || line.req === undefined) return false;
    const w = this.waiting.get(line.req);
    this.waiting.delete(line.req);
    if (line.type === "error") w?.reject(new Error(String(line.body.message ?? "failed")));
    else w?.resolve(line.body);
    return w !== undefined;
  }
}
