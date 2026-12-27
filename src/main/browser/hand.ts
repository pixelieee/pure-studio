// An agent's hand in one web page: it reads the page, and clicks, types and scrolls there with real input, through
// Chromium's debugging protocol. This works in a page out of sight too, and takes the keyboard from nobody. One thing at a
// time; each waits until the page has come to rest, but not for ever.
import type { Debugger, WebContents } from "electron";
import { type Answer, type Box, onDialog } from "./dialogs.ts";
import { clickAt, keyFor } from "./keys.ts";
import { type AXNode, fieldsOf, type Named, namedOf, outline } from "./outline.ts";
import { GONE, HIDDEN, MOVE_MS, PRESSES, pointAt, SHOWN } from "./pointer.ts";
import { CHOOSE, DIFFERS, type Found, GUARDED, KIND, type Kind, PARSED, POINT, SET, scrolledFrom, TAKE, TOP } from "./scripts.ts";

/** A page is at rest when it has loaded nothing for so long, in ms. */
const QUIET = 250;
/** A request that goes on for longer than this waits for news, and is not waited for. */
const SLOW = 5000;
/** The longest wait after a step, and for a page that was asked for. */
const AFTER = 6000;
const OPENING = 20_000;
/** The longest that Chromium may take for one thing. */
const ANSWER = 10_000;
/** An agent that has done nothing in a page for so long is elsewhere, in ms. Between two steps it holds the page, or a menu would close. */
const IDLE = 30_000;
/** How large a page is that nobody has seen yet, in px. */
const UNSEEN = { width: 1024, height: 768 };
/** The widest picture, in px: more tells a model nothing. */
const WIDE = 1280;
/** What a page needs before it can be used; pictures and films it does not. */
const NEEDED = new Set(["Document", "Script", "XHR", "Fetch", "Stylesheet"]);

/** A thing in a page: the document it is in, its node there, and what it was when the agent was told of it. */
export interface Thing extends Named {
  frame: string;
  loader: string;
  node: number;
}
interface Frame {
  frame: { id: string; loaderId: string };
  childFrames?: Frame[];
}
interface Remote {
  result: { value?: unknown };
  exceptionDetails?: { text: string };
}

/** What was read of a page. `doc` names the document: another one has another name. */
export interface Seen {
  doc: string;
  lines: string[];
}

const NOT_NOW = "The page is gone or has changed. Read it again.";
const SECRET =
  "This is for a password or a code, which only the user may fill in. Stop here: tell them in the conversation what to do in this tab, and to say when it is done. It stays open for them.";
const FILE = "Only the user can choose a file: tell them in the conversation to do that in this tab, and to say when it is done.";
/** Doing it again could order a thing twice. */
const UNKNOWN = "The page does not answer. It is not known whether that was done: read the page before you do it again.";
/** The refs of before are not to be trusted then. */
export const STIRRED = "The user has clicked or typed in this page since you read it. Read it again before you go on.";

export class Hand {
  /** What the page did that is seen nowhere on it, in words for the model. Whoever tells it empties this. */
  notes: string[] = [];
  /** Another page that a step opened, by its name. */
  opened: string | undefined;
  /** Input of the agent is on its way into the page. All other is the user's. */
  sending = false;
  /** How often the user has clicked or typed in the page. */
  stirs = 0;
  /** The answer of the server to the last address, when it was a failure. */
  status = 0;
  private readonly contents: WebContents;
  private readonly bug: Debugger;
  private readonly unseen: () => boolean;
  private readonly requests = new Map<string, number>();
  private readonly waiting = new Set<() => void>();
  private ready: Promise<unknown> | undefined;
  private size = UNSEEN;
  private tail: Promise<unknown> = Promise.resolve();
  private steps = 0;
  private idle: NodeJS.Timeout | undefined;
  private consent = false;
  /** Input has gone out in this step. */
  private went = false;

  /** `unseen`: whether nobody sees the page now. */
  constructor(contents: WebContents, unseen: () => boolean) {
    this.contents = contents;
    this.bug = contents.debugger;
    this.unseen = unseen;
    this.bug.on("message", (_, method, params) => this.hear(method, params));
    this.bug.on("detach", () => {
      this.ready = undefined;
    });
    contents.on("did-navigate", (_, _url, status) => {
      this.status = status >= 400 ? status : 0;
    });
    onDialog(contents, this.answer);
  }

  /** Whether it is at work, so that what the page does now is the agent's doing. */
  get busy(): boolean {
    return this.steps > 0;
  }

  /** The user has clicked or typed in the page. */
  stir(): void {
    this.stirs++;
  }

  /** Let go of the page: it no longer takes itself for the one in front, and rests like any other out of sight. */
  release(): void {
    clearTimeout(this.idle);
    this.tail = this.tail.then(async () => {
      if (this.busy || !this.ready) return;
      await this.evaluate(GONE).catch(() => {});
      // Meanwhile it may have begun with something else.
      if (this.busy || this.contents.isDestroyed()) return;
      if (this.bug.isAttached()) this.bug.detach();
      this.contents.setBackgroundThrottling(true);
      this.ready = undefined;
      this.requests.clear();
    });
  }

  /** The user sees the page from now on, or not any more. `size`: as large as it was seen last. */
  fit(size?: { width: number; height: number }): void {
    if (size?.width && size.height) this.size = { width: size.width, height: size.height };
    if (this.ready) this.measure().catch(() => {});
  }

  /** Out of sight a page has no size of its own, and nothing in it can be clicked. */
  private measure(most?: number): Promise<unknown> {
    return this.unseen()
      ? this.send("Emulation.setDeviceMetricsOverride", { ...this.size, deviceScaleFactor: 0, mobile: false }, most)
      : this.send("Emulation.clearDeviceMetricsOverride", {}, most);
  }

  /** Do something in the page after what was begun there before, and wait until it is at rest. */
  step<T>(signal: AbortSignal, work: () => Promise<T>, consent = false): Promise<T> {
    this.steps++;
    clearTimeout(this.idle);
    const turn = this.tail.then(async () => {
      try {
        signal.throwIfAborted();
        this.ready ??= this.begin().catch((e) => {
          this.ready = undefined;
          throw e;
        });
        // One that has not been anywhere yet answers only once it goes there, in this step.
        const been = !!this.contents.getURL();
        if (been) await this.ready;
        // Or a click could open a dialog of the system. The user's own clicks do.
        if (been) await this.send("Page.setInterceptFileChooserDialog", { enabled: true });
        this.consent = consent;
        this.went = false;
        this.opened = undefined;
        const [done] = await Promise.all([work(), this.ready]);
        await this.parsed().catch(() => {}); // it went elsewhere meanwhile
        await this.rest(AFTER, signal);
        return done;
      } finally {
        this.consent = false;
        if (this.ready) await this.send("Page.setInterceptFileChooserDialog", { enabled: false }).catch(() => {});
        this.steps--;
        if (!this.steps) this.idle = setTimeout(() => this.release(), IDLE).unref();
      }
    });
    this.tail = turn.catch(() => {});
    return turn;
  }

  /** Have the page go to an address, in a step. `go` sends it there; it is back once the page is there, or did not open. */
  async arrive(go: () => void): Promise<void> {
    const { contents } = this;
    await new Promise<void>((resolve) => {
      const failed = (_: unknown, code: number, _words: string, _url: string, main: boolean) => main && code !== -3 && end();
      const end = () => {
        clearTimeout(timer);
        contents.off("did-navigate", end);
        contents.off("did-fail-load", failed);
        contents.off("destroyed", end);
        resolve();
      };
      const timer = setTimeout(() => {
        this.notes.push("The page has not answered yet.");
        end();
      }, OPENING);
      contents.on("did-navigate", end);
      contents.on("did-fail-load", failed);
      contents.on("destroyed", end);
      go();
    });
  }

  /** The page as text. `refFor` names a thing that can be used. */
  async read(refFor: (thing: Thing) => string): Promise<Seen> {
    const { frameTree } = await this.send<{ frameTree: Frame }>("Page.getFrameTree");
    return { doc: frameTree.frame.loaderId, lines: await this.linesOf(frameTree, refFor, true) };
  }

  /** A click on a thing, in a step. */
  async click(thing: Thing): Promise<void> {
    await this.same(thing);
    const { kind, shut } = await this.on<Kind>(thing, KIND);
    if (shut === "disabled") throw new Error("It is disabled.");
    if (kind === "file") throw new Error(FILE);
    if (kind === "choice") throw new Error("This is a list to choose from: use browser_type with the words of the option.");
    await this.press(thing);
  }

  /** Put a text into a field in place of what is there, choose an option, or set a date. Returns what is there now, if it is something else. */
  async type(thing: Thing, text: string): Promise<string> {
    await this.same(thing);
    const { kind, secret, shut } = await this.on<Kind>(thing, KIND);
    if (secret) throw new Error(SECRET);
    if (kind === "file") throw new Error(FILE);
    if (shut) throw new Error(shut === "disabled" ? "It is disabled." : "It can only be read.");
    if (kind === "other") throw new Error("Nothing can be typed into it.");
    if (kind !== "text") {
      await this.pointOf(thing).then(this.show, () => {}); // it need not be in sight for that
      await this.on(thing, kind === "choice" ? CHOOSE : SET, text);
      return "";
    }
    const { stirs } = this;
    await this.press(thing);
    if (!(await this.on<boolean>(thing, TAKE))) throw new Error("The field does not take the keyboard.");
    // The click may have led to another field.
    if (await this.guarded()) throw new Error(SECRET);
    if (stirs !== this.stirs) throw new Error(STIRRED);
    if (text) await this.send("Input.insertText", { text });
    else await this.strike("Delete");
    return this.on<string>(thing, DIFFERS, text).catch(() => ""); // the page went on by itself
  }

  /** Press a key, wherever the keyboard is in the page. */
  async strike(name: string): Promise<void> {
    const { events, writes } = keyFor(name);
    if (writes && (await this.guarded())) throw new Error(SECRET);
    await this.input("Input.dispatchKeyEvent", events);
  }

  /** Turn the wheel over the middle of the page, or over a thing, by most of a screen. Where the page is then, in screens. */
  async scroll(down: boolean, thing?: Thing): Promise<[at: number, of: number]> {
    const { cssVisualViewport: view } = await this.send<{ cssVisualViewport: { clientWidth: number; clientHeight: number } }>(
      "Page.getLayoutMetrics",
    );
    if (thing) await this.same(thing);
    const { x, y } = thing ? await this.pointOf(thing) : { x: view.clientWidth / 2, y: view.clientHeight / 2 };
    await this.show({ x, y });
    const top = await this.evaluate<number>(TOP);
    const deltaY = Math.round(view.clientHeight * 0.85) * (down ? 1 : -1);
    await this.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY });
    // A page that has room to go is given longer to begin: a busy one answers late, and would be said to stand still.
    return this.evaluate<[number, number]>(scrolledFrom(top, thing ? 400 : 1500));
  }

  /** What can be seen of the page, as a JPEG in base64. */
  async picture(): Promise<string> {
    const { cssVisualViewport: v } = await this.send<{
      cssVisualViewport: Record<"pageX" | "pageY" | "clientWidth" | "clientHeight", number>;
    }>("Page.getLayoutMetrics");
    const dense = await this.evaluate<number>("devicePixelRatio");
    const scale = Math.min(1, WIDE / v.clientWidth) / (dense || 1);
    const clip = { x: v.pageX, y: v.pageY, width: v.clientWidth, height: v.clientHeight, scale };
    await this.evaluate(HIDDEN);
    try {
      return (await this.send<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: 75, clip })).data;
    } finally {
      await this.evaluate(SHOWN).catch(() => {});
    }
  }

  private async begin(): Promise<void> {
    if (!this.bug.isAttached()) this.bug.attach("1.3");
    this.contents.setBackgroundThrottling(false);
    await Promise.all([
      this.send("Page.enable", {}, OPENING),
      // Only to know what is under way: nothing of it is kept.
      this.send("Network.enable", { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }, OPENING),
      // Out of sight a page takes no input otherwise.
      this.send("Emulation.setFocusEmulationEnabled", { enabled: true }, OPENING),
      this.measure(OPENING),
    ]);
  }

  private async send<T = unknown>(method: string, params: Record<string, unknown> = {}, most = ANSWER): Promise<T> {
    if (this.contents.isDestroyed()) throw new Error(NOT_NOW);
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(this.went ? UNKNOWN : "The page does not answer.")), most);
    });
    try {
      return (await Promise.race([this.bug.sendCommand(method, params), late])) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private hear(method: string, p: Record<string, unknown>): void {
    const id = String(p.requestId);
    if (method === "Network.requestWillBeSent" && NEEDED.has(String(p.type))) this.requests.set(id, Date.now());
    else if (method === "Network.loadingFinished" || method === "Network.loadingFailed") this.requests.delete(id);
    else if (method === "Page.frameNavigated" && !(p.frame as { parentId?: string }).parentId) {
      const own = String((p.frame as { loaderId?: string }).loaderId);
      for (const r of [...this.requests.keys()]) if (r !== own) this.requests.delete(r);
    } else if (method === "Page.fileChooserOpened") this.notes.push(`The page asked for a file. ${FILE}`);
    else return;
    for (const look of [...this.waiting]) look();
  }

  private async parsed(): Promise<void> {
    const { frameTree } = await this.send<{ frameTree: Frame }>("Page.getFrameTree");
    await this.evaluate(PARSED);
    // Of the first document of a page Chromium does not tell that it is there.
    this.requests.delete(frameTree.frame.loaderId);
  }

  /** Wait until nothing is on its way, for so long at most. */
  private rest(most: number, signal: AbortSignal): Promise<void> {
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

  private answer = ({ kind, message }: Box): Answer => {
    if (!this.busy && !this.unseen()) return null;
    const ok = kind === "alert" || (kind === "confirm" && this.consent);
    const said = JSON.stringify(message.replace(/\s+/g, " ").slice(0, 300));
    this.notes.push(
      kind === "alert"
        ? `The page showed a message: ${said}`
        : `The page asked: ${said}. The answer was ${ok ? "OK" : "Cancel"}.${kind === "confirm" && !ok ? " To answer OK, click again with accept: true." : ""}`,
    );
    return { ok };
  };

  private async linesOf(tree: Frame, refFor: (thing: Thing) => string, main: boolean): Promise<string[]> {
    const { id, loaderId } = tree.frame;
    const { nodes } = await this.send<{ nodes: AXNode[] }>("Accessibility.getFullAXTree", main ? {} : { frameId: id });
    const frames = new Map<number, string[]>();
    for (const child of tree.childFrames ?? []) {
      const lines = this.linesOf(child, refFor, false);
      const owner = this.send<{ backendNodeId: number }>("DOM.getFrameOwner", { frameId: child.frame.id });
      // One that goes while it is read is left out.
      await Promise.all([lines, owner]).then(
        ([lines, { backendNodeId }]) => frames.set(backendNodeId, lines),
        () => {},
      );
    }
    const base = { frame: id, loader: loaderId };
    const secrets = new Set<number>();
    await Promise.all(
      fieldsOf(nodes).map(async (node) => {
        // One that can't be looked at is not shown either.
        const kind = await this.on<Kind>({ ...base, node }, KIND).catch(() => null);
        if (kind?.secret !== false) secrets.add(node);
      }),
    );
    return outline(nodes, { frames, secret: (node) => secrets.has(node), refFor: (node, what) => refFor({ ...base, node, ...what }) });
  }

  /** Throws unless a thing is still what the agent was told, and the user has read: a page may give a button another meaning. */
  private async same(thing: Thing): Promise<void> {
    const { frameTree } = await this.send<{ frameTree: Frame }>("Page.getFrameTree");
    const all = (f: Frame): Frame[] => [f, ...(f.childFrames ?? []).flatMap(all)];
    if (!all(frameTree).some(({ frame }) => frame.id === thing.frame && frame.loaderId === thing.loader)) throw new Error(NOT_NOW);
    const params = { backendNodeId: thing.node, fetchRelatives: false };
    const { nodes } = await this.send<{ nodes: AXNode[] }>("Accessibility.getPartialAXTree", params).catch(() => ({ nodes: [] }));
    const now = nodes[0] && namedOf(nodes[0]);
    if (now?.role !== thing.role || now.name !== thing.name)
      throw new Error("It is not there any more, or has become something else. Read the page again.");
  }

  /** Run one of our functions on a thing, in a world where the page's scripts can't see it. */
  private async on<T>(thing: Pick<Thing, "frame" | "node">, script: string, ...args: string[]): Promise<T> {
    const world = { frameId: thing.frame, worldName: "studio" };
    const { executionContextId } = await this.send<{ executionContextId: number }>("Page.createIsolatedWorld", world);
    const { object } = await this.send<{ object: { objectId: string } }>("DOM.resolveNode", {
      backendNodeId: thing.node,
      executionContextId,
    });
    const { result, exceptionDetails } = await this.send<Remote>("Runtime.callFunctionOn", {
      objectId: object.objectId,
      functionDeclaration: script,
      arguments: args.map((value) => ({ value })),
      returnByValue: true,
      awaitPromise: true,
    });
    if (exceptionDetails) throw new Error("It can't be used.");
    const found = result.value as Found<T>;
    if (typeof found === "object" && found && "problem" in found) throw new Error(found.problem);
    return found as T;
  }

  /** The value of one of our expressions in the page's main document, in the same world. */
  private async evaluate<T>(expression: string): Promise<T> {
    const { frameTree } = await this.send<{ frameTree: Frame }>("Page.getFrameTree");
    const world = { frameId: frameTree.frame.id, worldName: "studio" };
    const { executionContextId: contextId } = await this.send<{ executionContextId: number }>("Page.createIsolatedWorld", world);
    const { result } = await this.send<Remote>("Runtime.evaluate", { expression, contextId, returnByValue: true, awaitPromise: true });
    return result.value as T;
  }

  /** Whether what is typed now would go where only the user may type. What can't be told counts as that. */
  private guarded = async (): Promise<boolean> => (await this.evaluate<boolean>(GUARDED)) !== false;

  private async pointOf(thing: Thing): Promise<{ x: number; y: number }> {
    await this.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: thing.node }).catch(() => {
      throw new Error("It has no place on the page where it can be clicked.");
    });
    return this.on(thing, POINT);
  }

  private async press(thing: Thing): Promise<void> {
    const at = await this.pointOf(thing);
    await this.show(at);
    // It may have moved while the pointer was on its way.
    const { x, y } = this.unseen() ? at : await this.pointOf(thing);
    await this.evaluate(PRESSES).catch(() => {});
    await this.input("Input.dispatchMouseEvent", clickAt(x, y));
  }

  /** Bring the pointer to a place. Only who looks at the page has to wait for it. */
  private show = async ({ x, y }: { x: number; y: number }): Promise<void> => {
    await this.evaluate(pointAt(x, y)).catch(() => {}); // a page without room for it is used all the same
    if (!this.unseen()) await new Promise((resolve) => setTimeout(resolve, MOVE_MS));
  };

  private async input(method: string, events: Record<string, unknown>[]): Promise<void> {
    this.sending = true;
    this.went = true;
    try {
      for (const event of events) await this.send(method, event);
    } finally {
      this.sending = false;
    }
  }
}
