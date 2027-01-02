// The questions of the app itself that wait for the user, those of all tasks.
import type { OwnAskNews, OwnQuestion, TypedLogin } from "../../shared/own-asks.ts";

/** What the user said; `reason` is why not, in their words. */
export interface Answer {
  allow: boolean;
  reason?: string;
  /** Which of several things the yes is for. */
  chosen?: string;
  /** What the user typed for a page: for nothing but its fields. */
  typed?: TypedLogin;
  /** Not the app: the user does it by hand. */
  alone?: boolean;
}

interface Open {
  task: string;
  same: string | undefined;
  /** The calls that go on with the answer. */
  waiting: Set<(answer: Answer | null) => void>;
}

export class Asks {
  /** Tells the window; false when there is none. */
  private readonly tell: (news: OwnAskNews) => boolean;
  private readonly open = new Map<string, Open>();
  private count = 0;

  constructor(tell: (news: OwnAskNews) => boolean) {
    this.tell = tell;
  }

  /**
   * What the user says; null when they were not there to say it, or nobody waits for it any more, as `signal` tells.
   * `same`: calls of a task that ask about the same thing at once are one question, and have one answer.
   */
  ask(task: string, question: OwnQuestion, signal: AbortSignal, same?: string): Promise<Answer | null> {
    if (signal.aborted) return Promise.resolve(null);
    const there = same !== undefined && [...this.open].find(([, o]) => o.task === task && o.same === same);
    const [id, one] = there || [`own ${++this.count}`, { task, same, waiting: new Set() } satisfies Open];
    return new Promise((resolve) => {
      const end = (answer: Answer | null) => {
        signal.removeEventListener("abort", gone);
        resolve(answer);
      };
      const gone = () => {
        one.waiting.delete(end);
        end(null);
        if (!one.waiting.size) this.settle(id, null);
      };
      signal.addEventListener("abort", gone);
      one.waiting.add(end);
      if (there) return;
      this.open.set(id, one);
      if (!this.tell({ task, kind: "ask", ask: { ...question, id } })) this.settle(id, null);
    });
  }

  settle(id: string, answer: Answer | null): void {
    const one = this.open.get(id);
    if (!one) return;
    this.open.delete(id);
    this.tell({ task: one.task, kind: "settled", id });
    for (const end of one.waiting) end(answer);
  }

  /** A task was stopped, or its turn is over: nothing that it asked is answered any more. */
  drop(task: string): void {
    for (const [id, one] of this.open) if (one.task === task) this.settle(id, null);
  }
}
