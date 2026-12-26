// What pure says about the tokens that were used: the answer to `usage`, on every conversation it has saved.

/** Numbers of tokens. `input` includes what came from the cache and what was written to it. */
export interface Tokens {
  input: number;
  output: number;
  cacheRead: number;
}

/** One model on one day. Older conversations do not say when, or with which model: those parts are missing. */
export interface DayUsage extends Tokens {
  /** "2026-12-27", on this computer's calendar. */
  day?: string;
  provider?: string;
  model?: string;
}

export interface TaskUsage extends Tokens {
  id: string;
  cwd: string;
  title: string;
}

export interface UsageReport {
  days: DayUsage[];
  tasks: TaskUsage[];
}
