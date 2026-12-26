// The web pages in the tabs of the pane. What they show is not ours and may be hostile, so each is a view of its own that
// the main process holds: a sandboxed process without Node and without our preload, so that `window.studio` does not
// exist in it, and with storage of its own. The window only says which page goes where, and hears how it stands.
import { type BrowserWindow, type Input, type Session, session, type WebContents, WebContentsView } from "electron";
import { isWeb } from "../shared/address.ts";
import type { PageAct, PageNews, PageNow, PagePlace } from "../shared/bridge.ts";
import { failureOf, keyOf } from "./page-names.ts";

/** After so long out of sight, in ms, a page is given up. It comes back at its address, as it was scrolled and filled in. */
const UNSEEN = 5 * 60_000;
/** Pages kept out of sight at most; the one that was seen last stays longest. */
const MANY = 3;
/** So long after a click or a key, in ms, a page may open another one, as in any browser. */
const RECENT = 5000;
/** The corners of a page, as its place in the window has them (css/web.css). */
const ROUND = 8;

type History = Parameters<WebContents["navigationHistory"]["restore"]>[0];

interface Page {
  id: string;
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
  /** When it was last seen, and last clicked or typed in. */
  seen: number;
  touched: number;
}

const BLANK: PageNow = { url: "", title: "", loading: false, back: false, forward: false };

export class Pages {
  private readonly all = new Map<string, Page>();
  private readonly window: () => BrowserWindow | null;
  private readonly tell: (news: PageNews) => void;
  private readonly dress: (page: WebContents) => void;
  private readonly unseen: number;
  private kept: Session | undefined;
  /** The keys that stay the window's while a page has the keyboard, by the names of `keyOf`. */
  keys: ReadonlySet<string> = new Set();

  /** `dress` gives a new page what every text of the window has: its menu. */
  constructor(p: {
    window: () => BrowserWindow | null;
    tell: (news: PageNews) => void;
    dress: (page: WebContents) => void;
    unseen?: number;
  }) {
    this.window = p.window;
    this.tell = p.tell;
    this.dress = p.dress;
    this.unseen = p.unseen || UNSEEN;
  }

  /** Open an address in a page, which begins with it. `take`: it gets the keyboard. */
  go(id: string, address: string, take: boolean): void {
    if (!isWeb(address)) throw new Error("not a web address");
    const page = this.all.get(id) ?? { id, now: BLANK, ready: false, take: false, seen: Date.now(), touched: 0 };
    this.all.set(id, page);
    page.history = undefined;
    page.view ??= this.make(page);
    const { webContents } = page.view;
    this.say(page, { url: address, loading: true, failed: undefined });
    // How it ends is told by the events below.
    webContents.loadURL(address).catch(() => {});
    page.take = take;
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
      case "focus":
        contents?.focus();
        break;
      case "reload":
        // Of one that failed only the address is there.
        if (contents && !page.now.failed) contents.reload();
        else this.go(id, page.now.url, false);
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
    if (!page.view) this.bringBack(page);
    this.show(page);
  }

  private show(page: Page): void {
    const { view, at } = page;
    if (!view || !at || !page.ready) return;
    view.setBounds(at);
    view.setVisible(true);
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

  closeAll(): void {
    for (const page of [...this.all.values()]) this.close(page);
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
    // Or nothing would have the keyboard.
    if (had) this.window()?.webContents.focus();
    page.seen = Date.now();
    this.rest(page);
    const hidden = [...this.all.values()].filter((p) => p.view && !p.at && !this.sounds(p));
    for (const p of hidden.sort((a, b) => b.seen - a.seen).slice(MANY)) this.giveUp(p);
  }

  private sounds = ({ view }: Page): boolean => !!view?.webContents.isCurrentlyAudible();

  private rest(page: Page): void {
    clearTimeout(page.timer);
    // What plays is listened to.
    page.timer = setTimeout(() => (this.sounds(page) ? this.rest(page) : this.giveUp(page)), this.unseen);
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
    else void load();
  }

  private end(page: Page): void {
    const { view } = page;
    if (!view) return;
    page.view = undefined;
    page.ready = false;
    const had = view.webContents.isFocused();
    const window = this.window();
    window?.contentView.removeChildView(view);
    // A view that is only taken away would keep its process.
    view.webContents.close();
    if (had) window?.webContents.focus();
  }

  private say(page: Page, change: Partial<PageNow>): void {
    const now = { ...page.now, ...change };
    if ((Object.keys(change) as (keyof PageNow)[]).every((k) => page.now[k] === now[k])) return;
    page.now = now;
    this.tell({ kind: "now", page: page.id, now });
  }

  /** Where pages keep their cookies: apart from the window's own, and from one start of the app to the next. */
  private storage(): Session {
    if (this.kept) return this.kept;
    const kept = session.fromPartition("persist:web");
    this.kept = kept;
    // Sites that know Electron by its name take it for an app of their own or a robot; ours is nobody's business.
    kept.setUserAgent(kept.getUserAgent().replace(/ (?!AppleWebKit|Chrome|Safari)[\w.-]+\/\S+/g, ""));
    // Camera, place, notifications, the clipboard, other programs: nobody is asked, so the answer is no.
    kept.setPermissionRequestHandler((_page, _permission, answer) => answer(false));
    kept.setPermissionCheckHandler(() => false);
    kept.setDevicePermissionHandler(() => false);
    kept.on("will-download", (e, item) => {
      e.preventDefault();
      this.tell({ kind: "download", address: item.getURL() });
    });
    return kept;
  }

  private make(page: Page): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        session: this.storage(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
        spellcheck: false,
        // A page that asks again and again can be made to stop.
        safeDialogs: true,
      },
    });
    view.setVisible(false);
    view.setBorderRadius(ROUND);
    this.window()?.contentView.addChildView(view);
    this.dress(view.webContents);
    this.listen(page, view.webContents);
    return view;
  }

  private listen(page: Page, contents: WebContents): void {
    /** Events of a view that was given up are old news. */
    const on = (f: () => void) => () => page.view?.webContents === contents && f();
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
    contents.on("did-navigate", (_, url) =>
      on(() => {
        // What stands in for a page that did not open is told as a failure.
        if (!isWeb(url)) return;
        // The title of a page that is there again is not told again.
        this.say(page, { url, title: url === page.now.url ? page.now.title : "", failed: undefined, ...steps() });
        page.ready = true;
        this.show(page);
      })(),
    );
    contents.on("did-navigate-in-page", (_, url, main) => main && on(() => this.say(page, { url, ...steps() }))());
    contents.on("page-title-updated", (_, title) => on(() => this.say(page, { title: title.slice(0, 200) }))());
    contents.on("did-fail-load", (_, code, _words, url, main) => {
      const failed = main && failureOf(code);
      if (failed) on(() => this.say(page, { url: isWeb(url) ? url : page.now.url, title: "", failed, ...steps() }))();
    });
    contents.on(
      "render-process-gone",
      on(() => this.say(page, { loading: false, failed: "crashed" })),
    );
    // Only the web: no files of this computer, and no address that starts another program.
    const guard = (e: { preventDefault(): void; url: string; isMainFrame: boolean }) =>
      e.isMainFrame && !isWeb(e.url) && e.preventDefault();
    contents.on("will-navigate", guard);
    contents.on("will-redirect", guard);
    // A page that wants to be asked before it is left would stay for ever, as nobody is asked.
    contents.on("will-prevent-unload", (e) => e.preventDefault());
    contents.on("input-event", (_, { type }) => {
      if (type === "mouseDown" || type === "keyDown" || type === "rawKeyDown") page.touched = Date.now();
    });
    // Never a window of its own: that would be a page without an address in sight. One that was just clicked gets a tab.
    contents.setWindowOpenHandler(({ url, disposition }) => {
      if (isWeb(url) && Date.now() - page.touched < RECENT) {
        // One click, one page.
        page.touched = 0;
        this.tell({ kind: "open", address: url, from: page.id, ...(disposition === "background-tab" && { behind: true as const }) });
      }
      return { action: "deny" };
    });
    contents.on("before-input-event", (e, input) => this.key(page, e, input));
  }

  /** The keyboard is the page's, but for the keys of a browser and those with which one gets out of it. */
  private key(page: Page, e: { preventDefault(): void }, input: Input): void {
    if (input.type !== "keyDown" || input.isComposing) return;
    const key = keyOf(input);
    const own = ({ "Ctrl+R": "reload", F5: "reload", "Alt+←": "back", "Alt+→": "forward" } as Record<string, PageAct>)[key];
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
