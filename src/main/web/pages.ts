// The web pages in the tabs of the pane. What they show is not ours and may be hostile, so each is a view of its own that
// the main process holds: a sandboxed process without Node and without our preload, so that `window.studio` does not
// exist in it, and with storage of its own. The window only says which page goes where, and hears how it stands.
import { type BrowserWindow, type Input, type Session, type WebContents, WebContentsView, type WindowOpenHandlerResponse } from "electron";
import { isWeb } from "../../shared/address.ts";
import type { PageAct, PageNews, PageNow, PagePlace } from "../../shared/bridge.ts";
import type { Picked } from "../../shared/picked.ts";
import { Hand } from "../browser/hand.ts";
import { clip } from "../browser/outline.ts";
import type { TakesOut } from "../browser/taken-out.ts";
import { NOT_NOW, theirs } from "../browser/why-not.ts";
import { isWriting } from "../browser/writing.ts";
import { BLANK, guard, isOf, type Page } from "./page.ts";
import { failureOf, keyOf, PAGE_KEYS } from "./page-names.ts";
import { FENCED, webStore } from "./site-storage.ts";
import type { Visits } from "./visits.ts";

/** After so long out of sight, in ms, a page is given up. It comes back at its address, as it was scrolled and filled in. */
const UNSEEN = 5 * 60_000;
/** Pages kept out of sight at most; the one that was seen last stays longest. */
const MANY = 3;
/** The longest wait for a page that an agent uses again, in ms. */
const OPENING = 30_000;
/** So long after the user did something in a page they still have it in hand, in ms. */
const HANDS = 5000;
/** So long after a click or a key, in ms, a page may open another one, as in any browser. */
const RECENT = 5000;
/** The corners of a page, as its place in the window has them (css/pane/web.css). */
const ROUND = 8;

export class Pages {
  private readonly all = new Map<string, Page>();
  private readonly window: () => BrowserWindow | null;
  private readonly tell: (news: PageNews) => void;
  private readonly dress: (page: WebContents) => void;
  private readonly visits: Visits;
  private readonly hides: () => TakesOut;
  private readonly unseen: number;
  private popups = 0;
  private led = 0;
  /** While what the pages kept is being cleared, none has a process. */
  private clearing = false;
  private kept: Session | undefined;
  /** The keys that stay the window's while a page has the keyboard, by the names of `keyOf`. */
  keys: ReadonlySet<string> = new Set();

  /** `dress` gives a new page what every text of the window has: its menu. `hides`: the passwords that no model is to see. */
  constructor(p: {
    window: () => BrowserWindow | null;
    tell: (news: PageNews) => void;
    dress: (page: WebContents) => void;
    visits: Visits;
    hides: () => TakesOut;
    unseen?: number;
  }) {
    this.window = p.window;
    this.tell = p.tell;
    this.dress = p.dress;
    this.visits = p.visits;
    this.hides = p.hides;
    this.unseen = p.unseen || UNSEEN;
  }

  /** Open an address in a page of a task, which begins with it. `take`: it gets the keyboard. */
  go(id: string, address: string, take: boolean, task: string): void {
    if (!isWeb(address)) throw new Error("not a web address");
    const page = this.all.get(id) ?? this.add(id, task);
    // Whoever sends it somewhere has it from then on.
    page.lent = undefined;
    if (page.now.led) this.say(page, { led: false });
    page.sent = address;
    this.load(page, address, take);
  }

  private add(id: string, task: string, more: Partial<Page> = {}): Page {
    const page: Page = { id, task, now: BLANK, ready: false, take: false, seen: Date.now(), touched: 0, used: 0, ...more };
    this.all.set(id, page);
    return page;
  }

  /** A page goes to another task. */
  own(id: string, task: string): void {
    const page = this.all.get(id);
    if (!page || page.task === task) return;
    page.task = task;
    page.lent = undefined;
  }

  /** The pages of a task that have an address: the one in sight first, then as they were last used. */
  of(task: string): { id: string; now: PageNow }[] {
    const mine = [...this.all.values()].filter((p) => p.task === task && isWeb(p.now.url));
    return mine.sort((a, b) => Number(!!b.at) - Number(!!a.at) || b.seen - a.seen);
  }

  /** Leave a page of an agent open for the user when the turn is over. */
  keep(task: string, id: string): void {
    this.mine(task, id).kept = true;
  }

  /** The turn of a task's agent is over: its own pages go, but for those that the user has seen or is to have, which are theirs now. */
  over(task: string): void {
    for (const page of [...this.all.values()]) {
      if (page.task !== task) continue;
      if (page.now.led && !page.kept) {
        this.close(page);
        this.tell({ kind: "closed", page: page.id });
        continue;
      }
      if (page.now.led) this.say(page, { led: false });
      page.lent = undefined;
      page.kept = false;
      page.hand?.release();
    }
  }

  /**
   * Open an address for the agent of a task, in a page of its own or in a new one; a page of the user it can only load
   * again. Back once it is there; which page it is.
   */
  async lead(task: string, address: string, signal: AbortSignal, id?: string): Promise<string> {
    if (!isWeb(address)) throw new Error("not a web address");
    if (this.clearing) throw new Error("The browser is being cleared. Try again.");
    const page = id === undefined ? this.beside(task, address) : this.mine(task, id);
    if (!this.mayAct(task, page.id)) throw new Error(theirs(address));
    page.view ??= this.make(page);
    const hand = this.handIn(page);
    await hand.step(signal, () => hand.arrive(() => this.load(page, address, false)));
    this.used(page);
    return page.id;
  }

  /** The hand of a task's agent in a page of that task, which is brought back if it was given up. */
  async hand(task: string, id: string, signal = AbortSignal.timeout(OPENING)): Promise<Hand> {
    const page = this.mine(task, id);
    if (this.clearing) throw new Error("The browser is being cleared. Try again.");
    const gone = !page.view;
    if (gone) this.bringBack(page);
    const hand = this.handIn(page);
    // A click meant to point would go to the agent's step, and the other way round.
    await hand.picked(signal);
    signal.throwIfAborted();
    // One that did not open is not on its way.
    if (!page.ready && (gone || !page.now.failed)) await hand.step(signal, async () => void (page.ready || (await hand.arrive(() => {}))));
    this.used(page);
    return hand;
  }

  /** Whether an agent may act in a page: always in its own; in the user's undefined while they were not asked. */
  mayAct(task: string, id: string): boolean | undefined {
    const page = this.mine(task, id);
    return page.now.led || page.lent;
  }

  /** The user's answer to that. `url`: where the page was when they were asked. */
  lend(task: string, id: string, url: string, may: boolean): void {
    const page = this.mine(task, id);
    if (page.now.url !== url) throw new Error(NOT_NOW);
    page.lent = may;
  }

  /** What was lent for one act goes back to how it was, if the page is still where it was. */
  takeBack(id: string, url: string, was: boolean | undefined): void {
    const page = this.all.get(id);
    if (page) page.lent = page.now.url === url ? was : undefined;
  }

  /** Whether the user is at work in a page: they did something there just now, or one of theirs has their keyboard in a field. */
  async inHand(task: string, id: string): Promise<boolean> {
    const { used, now, view } = this.mine(task, id);
    return Date.now() - used < HANDS || (!now.led && !!view && (await isWriting(view.webContents)));
  }

  private mine(task: string, id: string): Page {
    const page = this.all.get(id);
    if (page?.task !== task) throw new Error("The tab was closed.");
    return page;
  }

  /** A new page for an agent, as a tab of its task that nobody has to look at. */
  private beside(task: string, address: string): Page {
    const page = this.add(`agent ${++this.led}`, task, { now: { ...BLANK, led: true } });
    this.tell({ kind: "open", address, task, page: page.id, behind: true });
    return page;
  }

  private handIn(page: Page): Hand {
    if (!page.hand) {
      page.hand = new Hand(
        page.view!.webContents,
        () => !page.at,
        () => !page.now.led && !page.lent,
        this.hides,
      );
      // Out of sight it stays as large as the user saw it, or it would be laid out anew.
      page.hand.fit(page.view!.getBounds());
    }
    return page.hand;
  }

  /** Out of sight it is given up some time after it was last used, not last seen. */
  private used(page: Page): void {
    page.seen = Date.now();
    if (page.at || !page.view) return;
    this.rest(page);
    this.thin();
  }

  private load(page: Page, address: string, take: boolean): void {
    page.history = undefined;
    this.say(page, { url: address, loading: true, failed: undefined });
    page.take = take;
    if (this.clearing) return;
    page.view ??= this.make(page);
    const { webContents } = page.view;
    // How it ends is told by the events below.
    webContents.loadURL(address).catch(() => {});
    if (page.ready) this.show(page);
  }

  act(id: string, what: PageAct): void {
    const page = this.all.get(id);
    if (!page) return;
    const contents = page.view?.webContents;
    switch (what) {
      case "close":
        this.close(page);
        break;
      case "stop":
        contents?.stop();
        break;
      case "unpick":
        page.hand?.endPick();
        break;
      case "focus":
        contents?.focus();
        break;
      case "reload":
        // Of one that failed only the address is there.
        if (contents && !page.now.failed) contents.reload();
        else this.load(page, page.now.url, false);
        break;
      case "back":
        contents?.navigationHistory.goBack();
        break;
      case "forward":
        contents?.navigationHistory.goForward();
    }
  }

  /** Show a page at a place in the window, in the pixels of the screen; or take it out of sight. Only one is seen. */
  place(id: string, at: PagePlace | null): void {
    const page = this.all.get(id);
    if (!page) return;
    if (!at) {
      this.hide(page);
      return;
    }
    for (const other of this.all.values()) if (other !== page) this.hide(other);
    clearTimeout(page.timer);
    page.timer = undefined;
    page.at = at;
    page.kept = true;
    if (!page.view && !this.clearing) this.bringBack(page);
    this.show(page);
  }

  private show(page: Page): void {
    const { view, at } = page;
    if (!view || !at || !page.ready) return;
    view.setBounds(at);
    view.setVisible(true);
    page.hand?.fit(at);
    if (page.take) view.webContents.focus();
    page.take = false;
  }

  /** What can be seen of a page. Null when there is nothing to be seen. */
  async picture(id: string): Promise<Electron.NativeImage | null> {
    const view = this.all.get(id)?.view;
    if (!view?.getVisible()) return null;
    const image = await view.webContents.capturePage().catch(() => null);
    return image?.isEmpty() ? null : image;
  }

  /** The same for a message to an agent: what a model is not to see is covered. Null too when nobody can tell where that is. */
  async pictureToSend(id: string): Promise<Electron.NativeImage | null> {
    const page = this.all.get(id);
    return page?.view?.getVisible() ? this.handIn(page).cover(() => this.picture(id)) : null;
  }

  /** Let the user point at something in a page, for a message. Null when they don't. */
  async pick(id: string): Promise<Picked | null> {
    const page = this.all.get(id);
    return page?.view?.getVisible() ? this.handIn(page).pick(() => this.picture(id)) : null;
  }

  closeAll(): void {
    for (const page of [...this.all.values()]) this.close(page);
  }

  /** Forget what the pages kept: who is signed in, their storage, the cache. Those that are open begin anew. */
  async clear(): Promise<void> {
    if (this.clearing) return;
    this.clearing = true;
    try {
      // First, or they would write it again.
      for (const page of this.all.values()) {
        this.giveUp(page);
        // What was typed in them and where they were scrolled to is of the same kind.
        if (page.history) page.history.entries = page.history.entries.map(({ url, title }) => ({ url, title }));
      }
      const kept = this.storage();
      await Promise.all([kept.clearData(), kept.clearAuthCache()]);
    } finally {
      this.clearing = false;
      for (const page of this.all.values())
        if (page.at && !page.view) {
          this.bringBack(page);
          this.show(page);
        }
    }
  }

  /** Change what is kept of these sites, and load the pages that show one of them again. */
  async withNew<T>(sites: readonly string[], act: (kept: Session) => Promise<T>): Promise<T> {
    const went = await act(this.storage());
    for (const page of this.all.values()) if (isOf(page.now.url, sites)) page.view?.webContents.reload();
    return went;
  }

  private close(page: Page): void {
    this.all.delete(page.id);
    clearTimeout(page.timer);
    this.end(page);
  }

  private hide(page: Page): void {
    const { view } = page;
    if (!page.at) return;
    page.at = undefined;
    if (!view) return;
    const had = view.webContents.isFocused();
    view.setVisible(false);
    page.hand?.fit();
    // Or nothing would have the keyboard.
    if (had) this.window()?.webContents.focus();
    page.seen = Date.now();
    this.rest(page);
    this.thin();
  }

  /** Give up those out of sight that are too many. An agent with many pages costs the user none. */
  private thin(): void {
    const hidden = [...this.all.values()].filter((p) => p.view && !p.at && !this.stays(p)).sort((a, b) => b.seen - a.seen);
    for (const led of [true, false]) for (const p of hidden.filter((p) => !!p.now.led === led).slice(MANY)) this.giveUp(p);
  }

  /** What plays is listened to, an agent is not left with half a step; and a page waits for the one it opened, as that one needs it. */
  private stays = (page: Page): boolean =>
    !!page.hand?.busy ||
    !!page.view?.webContents.isCurrentlyAudible() ||
    [...this.all.values()].some((p) => p.at && (p.opener === page || page.opener === p));

  private rest(page: Page): void {
    clearTimeout(page.timer);
    page.timer = setTimeout(() => (this.stays(page) ? this.rest(page) : this.giveUp(page)), this.unseen);
    page.timer.unref();
  }

  /** End the process of a page, and keep where it was. */
  private giveUp(page: Page): void {
    clearTimeout(page.timer);
    page.timer = undefined;
    const history = page.view?.webContents.navigationHistory;
    if (!history) return;
    const entries = history.getAllEntries();
    page.history = entries.length && !page.now.failed ? { entries, index: history.getActiveIndex() } : undefined;
    this.end(page);
    // One that never came would be on its way for ever.
    this.say(page, { loading: false });
  }

  private bringBack(page: Page): void {
    page.view = this.make(page);
    const { webContents } = page.view;
    const { history } = page;
    page.history = undefined;
    const load = () => webContents.loadURL(page.now.url).catch(() => {});
    if (history) webContents.navigationHistory.restore(history).catch(load);
    else if (page.now.url) void load();
  }

  private end(page: Page): void {
    const { view } = page;
    if (!view) return;
    page.view = undefined;
    page.hand = undefined;
    page.ready = false;
    // Neither finds the other any more.
    page.opener = undefined;
    for (const p of this.all.values()) if (p.opener === page) p.opener = undefined;
    const window = this.window();
    window?.contentView.removeChildView(view);
    // It is gone already when the page closed itself.
    const contents = view.webContents as WebContents | undefined;
    if (!contents || contents.isDestroyed()) return;
    const had = contents.isFocused();
    // A view that is only taken away would keep its process.
    contents.close();
    if (had) window?.webContents.focus();
  }

  private say(page: Page, change: Partial<PageNow>): void {
    const now = { ...page.now, ...change };
    if ((Object.keys(change) as (keyof PageNow)[]).every((k) => page.now[k] === now[k])) return;
    page.now = now;
    this.tell({ kind: "now", page: page.id, now });
  }

  private storage(): Session {
    if (this.kept) return this.kept;
    const kept = webStore((address, by) => {
      // It is told to who asked for it.
      const hand = [...this.all.values()].find((p) => p.view?.webContents === by)?.hand;
      if (hand?.acting) hand.notes.push("The page wanted to download a file, which does not happen here.");
      else this.tell({ kind: "download", address });
    });
    this.kept = kept;
    return kept;
  }

  /** `contents`: those that Chromium made for a page that another one opened; they came with the same fence. */
  private make(page: Page, contents?: WebContents): WebContentsView {
    const view = new WebContentsView(contents ? { webContents: contents } : { webPreferences: { ...FENCED, session: this.storage() } });
    view.setVisible(false);
    view.setBorderRadius(ROUND);
    const add = () => this.window()?.contentView.addChildView(view);
    // One that a page opened takes the keyboard as it goes to its address, whatever it was told: an agent's is not in the
    // window until then.
    if (contents && page.now.led) contents.once("did-navigate", add);
    else add();
    this.dress(view.webContents);
    this.listen(page, view);
    return view;
  }

  /**
   * A page that another one opened as a window of its own, which is how one signs in with an account of somewhere else.
   * It gets a tab too, with its address, but the two can talk to each other as in any browser.
   */
  private popup(opener: Page, address: string): WindowOpenHandlerResponse {
    return {
      action: "allow",
      // It is ours to end.
      outlivesOpener: true,
      overrideBrowserWindowOptions: { webPreferences: FENCED },
      createWindow: (options) => {
        const { webContents } = options as { webContents?: WebContents };
        if (!webContents) throw new Error("a page without contents");
        const id = `popup ${++this.popups}`;
        const led = !!opener.hand?.acting;
        const now = { ...BLANK, url: address, loading: !!address, led };
        const page = this.add(id, opener.task, { now, take: !led, opener });
        if (led && address) opener.hand!.opened = id;
        page.view = this.make(page, webContents);
        this.tell({ kind: "open", address, from: opener.id, page: id, ...(led && { behind: true as const }) });
        this.tell({ kind: "now", page: id, now: page.now });
        return webContents;
      },
    };
  }

  private listen(page: Page, view: WebContentsView): void {
    /** Events of a view that was given up are old news. */
    const on = (f: () => void) => () => page.view === view && f();
    const { webContents: contents } = view;
    const { navigationHistory: history } = contents;
    const steps = () => ({ back: history.canGoBack(), forward: history.canGoForward() });
    contents.on(
      "did-start-loading",
      on(() => this.say(page, { loading: true })),
    );
    contents.on(
      "did-stop-loading",
      on(() => this.say(page, { loading: false, ...steps() })),
    );
    /** The user's yes is for the page that they saw, and for where the agent goes from there: not for one that they go to. */
    const went = (url: string) => {
      const bare = (u: string) => u.replace(/#.*/, "");
      if (!page.hand?.acting && bare(url) !== bare(page.now.url)) page.lent = undefined;
    };
    contents.on("did-navigate", (_, url, status) =>
      on(() => {
        went(url);
        page.visit = isWeb(url) && status < 400 ? page.sent : undefined;
        page.sent = undefined;
        if (page.visit) this.visits.add(page.visit);
        if (!isWeb(url)) {
          // What stands in for a page that did not open is told as a failure. Any other may be written by the page that
          // opened this one, and must not be seen under the address that was here before.
          if (!url.startsWith("chrome-error:")) {
            page.ready = false;
            page.view?.setVisible(false);
            this.say(page, { url: "", title: "", failed: undefined, ...steps() });
          }
          return;
        }
        // The title of a page that is there again is not told again.
        this.say(page, { url, title: url === page.now.url ? page.now.title : "", failed: undefined, ...steps() });
        page.ready = true;
        this.show(page);
      })(),
    );
    contents.on(
      "did-navigate-in-page",
      (_, url, main) =>
        main &&
        isWeb(url) &&
        on(() => {
          // Once it has its title, another place of it has another one.
          if (page.now.title) page.visit = undefined;
          went(url);
          this.say(page, { url, ...steps() });
        })(),
    );
    contents.on("page-title-updated", (_, title, own) =>
      on(() => {
        this.say(page, { title: clip(title, 200) });
        // Without one of its own Chromium takes the address.
        if (page.visit && own) this.visits.name(page.visit, this.hides().from(page.now.title));
      })(),
    );
    contents.on("did-fail-load", (_, code, _words, url, main) => {
      const failed = main && failureOf(code);
      if (failed) on(() => this.say(page, { url: isWeb(url) ? url : page.now.url, title: "", failed, ...steps() }))();
    });
    contents.on(
      "render-process-gone",
      on(() => this.say(page, { loading: false, failed: "crashed" })),
    );
    guard(contents);
    contents.on("input-event", (_, { type }) => {
      const acts = type === "mouseDown" || type === "keyDown" || type === "rawKeyDown";
      if (!acts && type !== "mouseWheel") return;
      if (acts) page.touched = Date.now();
      if (page.hand?.sending) return;
      // In a page of the agent's own whoever looks at it may scroll.
      if (!acts && page.now.led) return;
      page.used = Date.now();
      page.hand?.stir();
    });
    // Never a window of its own: that would be a page without an address in sight. One that was just clicked gets a tab.
    contents.setWindowOpenHandler(({ url, disposition }) => {
      const popup = disposition === "new-window";
      // A sign-in often opens an empty one, and sends it to its address then.
      if (Date.now() - page.touched >= RECENT || !(isWeb(url) || (popup && url === "about:blank"))) return { action: "deny" };
      // One click, one page.
      page.touched = 0;
      if (popup) return this.popup(page, isWeb(url) ? url : "");
      if (page.hand?.acting) {
        // The agent goes on there, and does not wait until somebody looks at it.
        const other = this.beside(page.task, url);
        page.hand.opened = other.id;
        this.load(other, url, false);
        return { action: "deny" };
      }
      this.tell({ kind: "open", address: url, from: page.id, ...(disposition === "background-tab" && { behind: true as const }) });
      return { action: "deny" };
    });
    contents.on(
      "destroyed",
      on(() => {
        const { opener } = page;
        this.close(page);
        this.tell({ kind: "closed", page: page.id, ...(opener && { opener: opener.id }) });
      }),
    );
    contents.on("before-input-event", (e, input) => this.key(page, e, input));
  }

  /** Tell the window of one of its own keys that was pressed elsewhere. False: it is none. */
  keyTaken(key: string): boolean {
    if (this.keys.has(key)) this.tell({ kind: "key", key });
    return this.keys.has(key);
  }

  /** The keyboard is the page's, but for the keys of a browser and those with which one gets out of it. */
  private key(page: Page, e: { preventDefault(): void }, input: Input): void {
    if (input.type !== "keyDown" || input.isComposing) return;
    const key = keyOf(input);
    if (key === "Esc" && page.hand?.picking) {
      e.preventDefault();
      page.hand.endPick();
      return;
    }
    const own = PAGE_KEYS[key];
    if (!own && !this.keys.has(key)) return;
    e.preventDefault();
    if (input.isAutoRepeat) return;
    if (own) this.act(page.id, own);
    else {
      this.window()?.webContents.focus();
      this.tell({ kind: "key", key });
    }
  }
}
