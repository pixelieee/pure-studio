// Pure. What can be chosen in a conversation with an agent: its model, how hard it thinks, what it may do unasked.
import type { Effort, Mode } from "../../shared/protocol.ts";

export interface Choice {
  id: string;
  /** What it is about: "model", "thought_level" and "mode" are known here. */
  about: string;
  now: string;
  values: { value: string; name: string }[];
  /** The agent has only the older `modes`, which are set by a request of their own. */
  older?: true;
}

const EFFORTS: readonly string[] = ["minimal", "low", "medium", "high", "xhigh", "max"] satisfies Effort[];

export const about = (choices: readonly Choice[], what: string): Choice | undefined => choices.find((c) => c.about === what);

/** The levels of the model in use that the window has words for. */
export const effortsOf = (choices: readonly Choice[]): Effort[] => {
  const has = about(choices, "thought_level")?.values.map((v) => v.value) ?? [];
  return EFFORTS.filter((e) => has.includes(e)) as Effort[];
};

export function effortOf(choices: readonly Choice[]): Effort | undefined {
  const now = about(choices, "thought_level")?.now;
  return effortsOf(choices).find((e) => e === now);
}

/** What the window calls the agent's own modes. Only those stand here that do what the window says of them. */
export type Modes = Readonly<Record<string, Mode>>;

const ORDER: readonly Mode[] = ["ask", "accept-edits", "plan", "auto"];

/** Those that can be chosen now, in the window's order. */
export const modesOf = (choices: readonly Choice[], modes: Modes): Mode[] => {
  const has = about(choices, "mode")?.values.map((v) => modes[v.value]) ?? [];
  return ORDER.filter((m) => has.includes(m));
};

/** What it may do now. One that is not known here counts as the widest: that warns, and promises nothing. */
export const modeOf = (choices: readonly Choice[], modes: Modes): Mode => {
  const now = about(choices, "mode")?.now;
  return now === undefined ? "auto" : (modes[now] ?? "auto");
};

/** The agent's own name for a mode of the window; undefined where it has none. */
export const nameFor = (choices: readonly Choice[], modes: Modes, mode: Mode): string | undefined =>
  about(choices, "mode")?.values.find((v) => modes[v.value] === mode)?.value;
