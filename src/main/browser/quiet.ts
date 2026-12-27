// What a page is loading, so that a step can wait until the page is at rest, but not for ever.

/** A page is at rest when it has loaded nothing for so long, in ms. */
const QUIET = 250;
/** A request that goes on for longer than this waits for news, and is not waited for. */
const SLOW = 5000;
/** What a page needs before it can be used; pictures and films it does not. */
const NEEDED = new Set(["Document", "Script", "XHR", "Fetch", "Stylesheet"]);

export class Quiet {
  /** What is under way, by the process that asked for it and its name there. */
  private readonly requests = new Map<string, number>();
  private readonly waiting = new Set<() => void>();

  /** What Chromium says of the network. `session`: the process of a frame of another site; "" for that of the page. */
  hear(method: string, p: Record<string, unknown>, session: string): void {
    const id = `${session} ${p.requestId}`;
    if (method === "Network.requestWillBeSent" && NEEDED.has(String(p.type))) this.requests.set(id, Date.now());
    else if (method === "Network.loadingFinished" || method === "Network.loadingFailed") this.requests.delete(id);
    else if (method === "Page.frameNavigated" && !(p.frame as { parentId?: string }).parentId) {
      const own = ` ${(p.frame as { loaderId?: string }).loaderId}`;
      this.drop((r) => r !== own);
    } else if (method === "Target.detachedFromTarget") this.drop((r) => r.startsWith(`${p.sessionId} `));
    else return;
    this.look();
  }

  /** This document is there: of the first one of a page Chromium does not tell it. */
  arrived(loader: string, session = ""): void {
    this.requests.delete(`${session} ${loader}`);
  }

  forget(): void {
    this.requests.clear();
  }

  /** Wait until nothing is on its way, for so long at most. */
  rest(most: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      let timer: NodeJS.Timeout | undefined;
      const end = () => {
        clearTimeout(timer);
        clearTimeout(last);
        this.waiting.delete(look);
        signal.removeEventListener("abort", end);
        resolve();
      };
      const look = () => {
        clearTimeout(timer);
        const now = Date.now();
        const ages = [...this.requests.values()].map((since) => now - since).filter((age) => age < SLOW);
        // Nothing tells when a request has become a slow one.
        timer = ages.length ? setTimeout(look, SLOW - Math.max(...ages)) : setTimeout(end, QUIET);
      };
      const last = setTimeout(end, most);
      this.waiting.add(look);
      signal.addEventListener("abort", end);
      look();
    });
  }

  private drop(which: (request: string) => boolean): void {
    for (const r of [...this.requests.keys()]) if (which(r)) this.requests.delete(r);
  }

  private look(): void {
    for (const look of [...this.waiting]) look();
  }
}
