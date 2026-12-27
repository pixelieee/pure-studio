// What the app itself asks the user before an agent goes on in a page. It does not leave that to pure, which asks nothing
// in some modes, and which a program that an agent starts could pass by.
import type { PageNews, PageQuestion } from "../../shared/bridge.ts";

interface Open {
  task: string;
  question: PageQuestion;
  offers: readonly string[];
  end: (answer: string | null) => void;
}

export class PageAsks {
  /** Tells the window; false when there is none. */
  private readonly tell: (news: PageNews) => boolean;
  private readonly open = new Map<string, Open>();
  private next = 1;

  constructor(tell: (news: PageNews) => boolean) {
    this.tell = tell;
  }

  /** Which of the answers that it offers the user gives; null for a no. `signal`: nobody waits for it any more. */
  ask(task: string, question: PageQuestion, offers: readonly string[], signal: AbortSignal): Promise<string | null> {
    if (signal.aborted) return Promise.resolve(null);
    const id = `ask ${this.next++}`;
    return new Promise((resolve) => {
      const stop = () => end(null);
      const end = (answer: string | null) => {
        signal.removeEventListener("abort", stop);
        this.open.delete(id);
        this.tell({ kind: "askOver", task, id });
        resolve(answer);
      };
      signal.addEventListener("abort", stop);
      this.open.set(id, { task, question, offers, end });
      if (!this.tell({ kind: "ask", task, id, question })) stop();
    });
  }

  /** The user's answer. One that was not offered is a no. */
  answer(id: string, says: unknown): void {
    const one = this.open.get(id);
    if (!one) return;
    const answer = one.offers.find((o) => o === says) ?? null;
    // About a tab it is for all that asks about that tab now.
    const same = (o: Open) => o === one || (o.question.what === "tab" && o.task === one.task && o.question.page === one.question.page);
    for (const o of [...this.open.values()].filter(same)) o.end(answer);
  }
}
