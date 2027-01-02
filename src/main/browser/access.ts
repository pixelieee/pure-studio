// How an agent process learns of the tools of this app: a file in the format of pure's `--mcp-config`, which holds the
// address and the secret of that one process, and is there as long as the process is. The secret stands in no command
// line, where every program of this computer could read it.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Runs, Told, ToolServer } from "./server.ts";

/** What one process is started with, and what is to be done once it is gone. */
export interface Given {
  /** The flag of pure and its value. */
  flag: [name: string, value: string];
  end(): void;
}

/** One server of this app, as pure is told of it. */
export interface Own {
  name: string;
  server: ToolServer;
  /** A client of a task's process has come. */
  begin: (task: string) => Runs;
  /** What is told of its tools to the process of a task, when that differs. Asked once for each process. */
  told?: (task: string) => Told;
  /** `readOnly`: what changes something is asked about by pure, as with any tool. `all`: the app asks the user itself. */
  autoApprove: "readOnly" | "all";
  /** Tools that pure is to ask about while a plan is made, and not to refuse. A pure that does not know this refuses. */
  askInPlan?: readonly string[];
  /** Whether a process that starts now is to have it; always, when this is absent. */
  on?: () => boolean;
}

export class Access {
  private readonly dir: string;
  private readonly own: readonly Own[];

  /** `dir` is this run's own. */
  constructor(dir: string, own: readonly Own[]) {
    this.dir = dir;
    this.own = own;
  }

  /** Null when it can't be: a task does its work without these tools too. */
  give = (task: string): Given | null => {
    const entries = this.own.flatMap((own) => {
      const entry = own.on?.() === false ? null : own.server.admit(() => own.begin(task), own.told?.(task));
      return entry ? [{ ...own, entry }] : [];
    });
    if (!entries.length) return null;
    const file = path.join(this.dir, `${randomBytes(8).toString("hex")}.json`);
    const mcpServers = Object.fromEntries(
      entries.map(({ name, entry, autoApprove, askInPlan }) => [
        name,
        {
          type: "http",
          url: entry.url,
          headers: { Authorization: `Bearer ${entry.secret}` },
          autoApprove,
          ...(askInPlan && { askInPlan }),
          // Known to the model from the start: one that has to look for them first looks elsewhere.
          exposure: "direct",
          protocol: "legacy",
          // The user may be asked during a call, and this is as long as pure waits. All else has an end of its own.
          timeouts: { connectSec: 5, listSec: 5, callSec: 3600 },
        },
      ]),
    );
    const end = () => {
      for (const { entry } of entries) entry.end();
    };
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, JSON.stringify({ mcpServers }), { mode: 0o600, flag: "wx" });
    } catch {
      end();
      return null;
    }
    return {
      flag: ["--mcp-config", file],
      end: () => {
        end();
        fs.rmSync(file, { force: true });
      },
    };
  };
}
