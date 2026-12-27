// What a task has for an agent: pure's own process, or one that speaks for the agent of another maker.
export interface Agent {
  /** A message that has no answer. */
  send(message: Record<string, unknown>): void;
  /** A request; rejects with a message for the user. */
  ask(message: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Let it save and end. */
  stop(): Promise<void>;
}
