// What is known of one web tab (pages.ts holds them all).
import type { WebContents, WebContentsView } from "electron";
import { isWeb } from "../../shared/address.ts";
import type { PageNow, PagePlace } from "../../shared/bridge.ts";
import type { Hand } from "../browser/hand.ts";

type History = Parameters<WebContents["navigationHistory"]["restore"]>[0];

/** A page, with or without a process of its own. */
export interface Page {
  id: string;
  /** The task whose tab it is: only its agent can use the page. */
  task: string;
  now: PageNow;
  /** Absent before the first address, and once the page was given up. */
  view?: WebContentsView | undefined;
  /** Where it is to be seen; absent while it is not. */
  at?: PagePlace | undefined;
  /** It has something to show: before that the window's own ground is there, and not a white one. */
  ready: boolean;
  /** It is to have the keyboard once it is seen. */
  take: boolean;
  /** What to bring back. */
  history?: History | undefined;
  /** Runs while it is out of sight. */
  timer?: ReturnType<typeof setTimeout> | undefined;
  /** The address it was sent to, until it opens; and after that, while it still shows what is there. */
  sent?: string | undefined;
  visit?: string | undefined;
  /** The page that opened it and is told how it went, as for a sign-in. While one of the two is seen, both stay. */
  opener?: Page | undefined;
  /** When it was last seen, when last clicked or typed in, and when the user did that or scrolled. */
  seen: number;
  touched: number;
  used: number;
  /** One of the user's: whether they allowed the agent to act in it, or refused that. It holds for this page and this turn. */
  lent?: boolean | undefined;
  /** The user has seen it, or is to have it when the turn is over. */
  kept?: boolean;
  /** The agent's hand in it, once it has used the page. */
  hand?: Hand | undefined;
}

/** One without an address yet. */
export const BLANK: PageNow = { url: "", title: "", loading: false, back: false, forward: false };

/** Whether an address is of one of these sites, or of a part of one. */
export function isOf(url: string, sites: readonly string[]): boolean {
  const host = URL.parse(url)?.hostname;
  return !!host && sites.some((s) => host === s || host.endsWith(`.${s}`));
}

/** Keep a page in the web: it opens no files of this computer, and no address that starts another program. */
export function guard(contents: WebContents): void {
  const stay = (e: { preventDefault(): void; url: string; isMainFrame: boolean }) => e.isMainFrame && !isWeb(e.url) && e.preventDefault();
  contents.on("will-navigate", stay);
  contents.on("will-redirect", stay);
  // A page that wants to be asked before it is left would stay for ever, as nobody is asked.
  contents.on("will-prevent-unload", (e) => e.preventDefault());
}
