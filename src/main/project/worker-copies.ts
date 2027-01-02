// The copies of a project that workers work in (git worktrees). They lie outside of the project, and the agent says where: only
// such a folder can be looked into besides the user's projects.
import path from "node:path";
import type { AgentLine } from "../../shared/protocol.ts";

export class Copies {
  private readonly known = new Set<string>();

  private add(folder: unknown): void {
    if (typeof folder === "string" && path.isAbsolute(folder)) this.known.add(folder);
  }

  /** Lines of a task's agent. */
  hear(lines: readonly AgentLine[]): void {
    for (const l of lines) if (l.kind === "event" && l.event.type === "subagent_start") this.add(l.event.worktree);
  }

  /** The workers of a conversation that is opened again, as the agent lists them. */
  listed(workers: unknown): void {
    if (Array.isArray(workers)) for (const w of workers) this.add((w as { worktree?: unknown } | null)?.worktree);
  }

  has(folder: string): boolean {
    return this.known.has(folder);
  }
}
