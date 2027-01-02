// A tab of the user is theirs: an agent may look at it, and does anything more only when the user lends it the tab. And
// nothing is done in a page that the user has in hand just then, whoever opened it.
import type { Asks } from "../agent/own-asks.ts";
import type { Call, Once } from "./once.ts";
import { IN_HAND, theirs } from "./why-not.ts";

/** What this has to know of the pages. */
export interface Lent {
  /** Whether an agent may act in a page: always in its own; in the user's undefined while they were not asked. */
  mayAct(task: string, id: string): boolean | undefined;
  lend(task: string, id: string, url: string, may: boolean): void;
  /** What was lent for one act goes back to how it was, if the page is still where it was. */
  takeBack(id: string, url: string, was: boolean | undefined): void;
  of(task: string): { id: string; now: { url: string; title: string } }[];
  inHand(task: string, id: string): Promise<boolean>;
}

/** So long an agent waits for the user to be done in a page, and so often it looks, in ms. */
const PATIENCE = 60_000;
const LOOKS = 200;

export class Lending {
  private readonly pages: Lent;
  private readonly asks: Asks;
  private readonly once: Once;
  /** The pages that are lent for one act just now, until it is over: no other act slips in. */
  private readonly loans = new Map<string, Promise<unknown>>();

  constructor(pages: Lent, asks: Asks, once: Once) {
    this.pages = pages;
    this.asks = asks;
    this.once = once;
  }

  /**
   * Do what a call of a task's agent does in a page, once it may, which can take as long as the user does. Throws what the
   * agent is told when it may not.
   */
  async during<T>(task: string, id: string, signal: AbortSignal, call: Call, work: () => Promise<T>): Promise<T> {
    while (this.loans.has(id)) await this.loans.get(id);
    const { pages } = this;
    const { url = "" } = pages.of(task).find((p) => p.id === id)?.now ?? {};
    const was = pages.mayAct(task, id);
    if (was || !this.once.take(task, call, id, url)) {
      await this.ready(task, id, signal);
      return work();
    }
    return this.loan(task, id, url, signal, work);
  }

  /** The same for what the user has just said yes to here, at this address. */
  async allowed<T>(task: string, id: string, url: string, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    while (this.loans.has(id)) await this.loans.get(id);
    return this.loan(task, id, url, signal, work);
  }

  /** Lend a page for one act, if it is not the agent's own or lent anyway. */
  private async loan<T>(task: string, id: string, url: string, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    const { pages } = this;
    const was = pages.mayAct(task, id);
    if (was) {
      await this.ready(task, id, signal);
      return work();
    }
    pages.lend(task, id, url, true);
    const done = this.ready(task, id, signal)
      .then(work)
      .finally(() => {
        this.loans.delete(id);
        pages.takeBack(id, url, was);
      });
    this.loans.set(
      id,
      done.catch(() => {}),
    );
    return done;
  }

  private async ready(task: string, id: string, signal: AbortSignal): Promise<void> {
    const { pages } = this;
    const { url = "", title = "" } = pages.of(task).find((p) => p.id === id)?.now ?? {};
    if (pages.mayAct(task, id) === undefined) {
      const answer = await this.asks.ask(task, { kind: "tab", page: id, title, url }, signal, id);
      signal.throwIfAborted();
      if (!answer) throw new Error(theirs(url));
      pages.lend(task, id, url, answer.allow);
    }
    if (!pages.mayAct(task, id)) throw new Error(theirs(url));
    for (const end = Date.now() + PATIENCE; await pages.inHand(task, id); await new Promise((r) => setTimeout(r, LOOKS))) {
      signal.throwIfAborted();
      if (Date.now() > end) throw new Error(IN_HAND);
    }
  }
}
