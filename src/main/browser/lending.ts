// A tab of the user is theirs: an agent may look at it, and does anything more only when the user lends it the tab. And
// nothing is done in a page that the user has in hand just then, whoever opened it.
import type { PageAsks } from "./page-asks.ts";
import { IN_HAND, theirs } from "./why-not.ts";

/** What this has to know of the pages. */
export interface Lent {
  /** Whether an agent may act in a page: always in its own; in the user's undefined while they were not asked. */
  mayAct(task: string, id: string): boolean | undefined;
  lend(task: string, id: string, url: string, may: boolean): void;
  of(task: string): { id: string; now: { url: string; title: string } }[];
  inHand(task: string, id: string): Promise<boolean>;
}

/** So long an agent waits for the user to be done in a page, and so often it looks, in ms. */
const PATIENCE = 60_000;
const LOOKS = 200;

export class Lending {
  private readonly pages: Lent;
  private readonly asks: PageAsks;

  constructor(pages: Lent, asks: PageAsks) {
    this.pages = pages;
    this.asks = asks;
  }

  /** Back once the agent of a task may act in a page, which can take as long as the user does. Throws what it is told when it may not. */
  async ready(task: string, id: string, signal: AbortSignal): Promise<void> {
    const { pages } = this;
    const { url = "", title = "" } = pages.of(task).find((p) => p.id === id)?.now ?? {};
    if (pages.mayAct(task, id) === undefined) {
      const yes = await this.asks.ask(task, { what: "tab", page: id, title, url }, ["yes"], signal);
      signal.throwIfAborted();
      pages.lend(task, id, url, !!yes);
    }
    if (!pages.mayAct(task, id)) throw new Error(theirs(url));
    for (const end = Date.now() + PATIENCE; await pages.inHand(task, id); await new Promise((r) => setTimeout(r, LOOKS))) {
      signal.throwIfAborted();
      if (Date.now() > end) throw new Error(IN_HAND);
    }
  }
}
