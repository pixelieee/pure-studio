// One process of the agent: its name, and what it answers when asked.
import type { AgentState } from "../../../shared/protocol.ts";

export interface Ready {
  id: string;
  project: string;
  /** Throws when it could not be started. */
  started: Promise<void>;
  /** What it says of itself first; null when it says nothing. */
  first: Promise<AgentState | null>;
}

let count = 0;

export const nextId = (): string => `t${++count}`;

export const ask = async (id: string, message: Record<string, unknown>) => (await window.studio.ask(id, message)) as unknown as AgentState;

export const stateOf = (id: string) => ask(id, { type: "state" });
