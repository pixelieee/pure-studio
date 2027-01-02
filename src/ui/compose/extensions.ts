// What the plus offers of the agent's extensions in the place where the next message goes: skills and MCP servers.
// Asked when its menu opens; what was known the last time is shown until then.
import { useState } from "react";
import { type Server, theirs } from "../../shared/config.ts";
import type { SkillEntry } from "../../shared/protocol.ts";
import { ask } from "../state/agents/calls.ts";
import { askAgent } from "../state/agents/processes.ts";
import type { Task } from "../state/state.ts";

export interface Extensions {
  skills: SkillEntry[];
  servers: Server[];
}

/** Null until the agent has answered once. */
const known = new Map<string, Extensions>();

/** `project` is where the next message goes, to `task` when there is one. */
export function useExtensions(project: string, task: Task | undefined): { now: Extensions | null; look: () => void } {
  const [, drawn] = useState(0);
  const look = () => {
    // Its own process knows best. One that rests is not started for this.
    const agent = (type: string): Promise<unknown> => (task?.live ? ask(task.id, { type }) : askAgent({ type }));
    // Each on its own: an older agent refuses what it does not know.
    const skills = agent("skills").then(
      (a) => (a as { skills: SkillEntry[] }).skills.filter((s) => s.userInvocable !== false),
      () => [],
    );
    const servers = agent("mcp").then(
      (a) => theirs((a as { servers: Server[] }).servers).filter((s) => s.state !== "off"),
      () => [],
    );
    void Promise.all([skills, servers]).then(([skills, servers]) => {
      known.set(project, { skills, servers });
      drawn((n) => n + 1);
    });
  };
  return { now: known.get(project) ?? null, look };
}
