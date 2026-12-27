// How an agent process learns of the tools of this app: a file in the format of pure's `--mcp-config`, which holds the
// address and the secret of that one process, and is there as long as the process is. The secret stands in no command
// line, where every program of this computer could read it.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { OWN_SERVER, type PageTool } from "../../shared/browser.ts";
import type { Runs, ToolServer } from "./server.ts";

/** What one process is started with, and what is to be done once it is gone. */
export interface Given {
  /** The flag of pure and its value. */
  flag: [name: string, value: string];
  end(): void;
}

/** To look at a page is part of making a plan, so pure is to ask about it then and not to refuse it. A pure that does not know this refuses. */
const IN_PLAN: PageTool[] = ["browser_open"];

export class Access {
  private readonly dir: string;
  private readonly server: ToolServer;
  private readonly begin: (task: string) => Runs;

  /** `dir` is this run's own. `begin`: a client of a task's process has come. */
  constructor(dir: string, server: ToolServer, begin: (task: string) => Runs) {
    this.dir = dir;
    this.server = server;
    this.begin = begin;
  }

  /** Null when it can't be: a task does its work without these tools too. */
  give = (task: string): Given | null => {
    const entry = this.server.admit(() => this.begin(task));
    if (!entry) return null;
    const file = path.join(this.dir, `${randomBytes(8).toString("hex")}.json`);
    const declared = {
      type: "http",
      url: entry.url,
      headers: { Authorization: `Bearer ${entry.secret}` },
      // What only looks at a page runs unasked, also while a plan is made; all else asks as any tool does.
      autoApprove: "readOnly",
      askInPlan: IN_PLAN,
      // Known to the model from the start: one that has to look for them first looks elsewhere.
      exposure: "direct",
      protocol: "legacy",
      // The user may be asked during a call. All else has an end of its own (tools.ts).
      timeouts: { connectSec: 5, listSec: 5, callSec: 3600 },
    };
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, JSON.stringify({ mcpServers: { [OWN_SERVER]: declared } }), { mode: 0o600, flag: "wx" });
    } catch {
      entry.end();
      return null;
    }
    return {
      flag: ["--mcp-config", file],
      end: () => {
        entry.end();
        fs.rmSync(file, { force: true });
      },
    };
  };
}
