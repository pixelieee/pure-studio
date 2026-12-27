// An agent's hand in one web page: it reads the page, and clicks, types and scrolls there with real input, through
// Chromium's debugging protocol. This works in a page out of sight too, and takes the keyboard from nobody. One thing at a
// time; each waits until the page has come to rest, but not for ever.
import { type Debugger, nativeImage, type WebContents } from "electron";
import { type Answer, type Box, onDialog } from "./dialogs.ts";
import { FOLLOW, type FrameNow, Frames, type Send } from "./frames.ts";
import { clickAt, keyFor } from "./keys.ts";
import { type AXNode, fieldsOf, type Named, namedOf, outline, usedAround } from "./outline.ts";
import { GONE, HIDDEN, MOVE_MS, PRESSES, pointAt, SHOWN, WAITS } from "./pointer.ts";
import { Quiet } from "./quiet.ts";
import {
  CHOOSE,
  DIFFERS,
  at as elementAt,
  HOLDER,
  INSIDE,
  SECRET as IS_SECRET,
  KIND,
  type Kind,
  OUTSIDE,
  PARSED,
  POINT,
  PRESSED,
  pressedSince,
  SCROLLED,
  SET,
  TAKE,
} from "./scripts.ts";
import { type Shot, sameAround } from "./shot.ts";
import { FILE, NOT_NOW, SECRET, STIRRED, theirs, UNKNOWN } from "./why-not.ts";
import { type Remote, World } from "./world.ts";

/** The longest wait after a step, and for a page that was asked for. */
const AFTER = 6000;
const OPENING = 20_000;
/** The longest that Chromium may take for one thing. */
const ANSWER = 10_000;
/** The longest that a frame of another site is waited for. */
const FRAME = 3000;
const TRIES = 4;
/** An agent that has done nothing in a page for so long is elsewhere, in ms. Between two steps it holds the page, or a menu would close. */
const IDLE = 30_000;
/** How large a page is that nobody has seen yet, in px. */
const UNSEEN = { width: 1024, height: 768 };
/** The widest picture, in px, and how good it is: more tells a model nothing. */
const WIDE = 1280;
const QUALITY = 75;

/** A thing in a page: the document it is in, its node there, and what it was when the agent was told of it. */
export interface Thing extends Named {
  frame: string;
  loader: string;
  node: number;
  /** The site of the frame that it is in, when that is another than the page's. */
  site?: string;
}
interface Described {
  node: { nodeName: string; backendNodeId: number; frameId?: string };
}
/** Elements that hold a frame. */
const FRAMED = /^(i?frame|object|embed)$/i;
interface Place {
  x: number;
  y: number;
}
/** What was read of a page. `doc` names the document: another one has another name. */
export interface Seen {
  doc: string;
  lines: string[];
}

/** A place of a picture as one of the page. */
const placeIn = (shot: Shot, { x, y }: Place): Place => ({ x: x / shot.scale, y: y / shot.scale });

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
  private readonly theirs: () => boolean;
  private readonly frames: Frames;
  private readonly world: World;
  private readonly quiet = new Quiet();
  private ready: Promise<unknown> | undefined;
  private size = UNSEEN;
  private tail: Promise<unknown> = Promise.resolve();
  private steps = 0;
  /** So many of them may act in the page; what `stirs` was when the last of these began; and whether the page takes itself for the one in front. */
  private acts = 0;
  private since = 0;
  private inFront = false;
  private idle: NodeJS.Timeout | undefined;
  private consent = false;
  /** Input has gone out in this step. */
  private went = false;
  /** The place of a picture where the pointer waits for the user's answer; and whether it is about to go there. */
  private waits: (Place & { shot: Shot }) | undefined;
  private pointing = false;

  /** `unseen`: whether nobody sees the page now. `theirs`: whether it is the user's, and may only be looked at. */
  constructor(contents: WebContents, unseen: () => boolean, theirs: () => boolean) {
    this.contents = contents;
    this.bug = contents.debugger;
    this.unseen = unseen;
    this.theirs = theirs;
    const send: Send = (method, params, session, most) => this.send(method, params, most, session);
    this.frames = new Frames(send, (session) => [
      ...this.prepare(ANSWER, session),
      ...(this.acts ? [this.keepChooser(true, session)] : []),
    ]);
    this.world = new World(send, this.frames);
    this.bug.on("message", (_, method, params, session) => this.hear(method, params, session ?? ""));
    this.bug.on("detach", () => {
      this.ready = undefined;
      this.frames.forget();
    });
    contents.on("did-navigate", (_, _url, status) => {
      this.status = status >= 400 ? status : 0;
    });
    onDialog(contents, this.answer);
  }

  /** Whether it is at work in the page. */
  get busy(): boolean {
    return this.steps > 0;
  }
  /** Whether it may act there now and the user has done nothing meanwhile, so that what the page does is the agent's doing. */
  get acting(): boolean {
    return this.acts > 0 && this.stirs === this.since;
  }

  /** The user has clicked or typed in the page, or scrolled it. */
  stir(): void {
    this.stirs++;
  }

  /**
   * The user is asked about a click at a place of a picture. While they see the page the pointer waits there, if the page still
   * looks so. Without a place: they are not asked any more, and the pointer `stays` for the click, or goes.
   */
  wait(at?: Place & { shot: Shot }, stays = false): void {
    this.waits = at;
    if (!stays) this.point();
  }

  private point(): void {
    if (this.pointing || this.unseen() || this.theirs()) return;
    this.pointing = true;
    this.step(new AbortController().signal, async () => {
      this.pointing = false;
      const { waits } = this;
      if (!waits || !sameAround(waits.shot, await this.picture(), waits)) return this.world.evaluate(GONE);
      await this.show(placeIn(waits.shot, waits));
      if (this.waits === waits) await this.world.evaluate(WAITS);
    }).catch(() => {
      this.pointing = false;
    });
  }

  /** Let go of the page: it no longer takes itself for the one in front, and rests like any other out of sight. */
  release(): void {
    clearTimeout(this.idle);
    if (this.waits && !this.unseen()) {
      this.idle = setTimeout(() => this.release(), IDLE).unref();
      return;
    }
    this.tail = this.tail.then(async () => {
      if (this.busy || !this.ready) return;
      await this.world.evaluate(GONE).catch(() => {});
      // Meanwhile it may have begun with something else.
      if (this.busy || this.contents.isDestroyed()) return;
      if (this.bug.isAttached()) this.bug.detach();
      this.contents.setBackgroundThrottling(true);
      this.ready = undefined;
      this.quiet.forget();
    });
  }

  /** The user sees the page from now on, or not any more. `size`: as large as it was seen last. */
  fit(size?: { width: number; height: number }): void {
    if (size?.width && size.height) this.size = { width: size.width, height: size.height };
    if (this.ready) this.measure().catch(() => {});
    if (this.waits) this.point();
  }

  /** Out of sight a page has no size of its own, and nothing in it can be clicked. */
  private measure(most?: number): Promise<unknown> {
    return this.unseen()
      ? this.send("Emulation.setDeviceMetricsOverride", { ...this.size, deviceScaleFactor: 0, mobile: false }, most)
      : this.send("Emulation.clearDeviceMetricsOverride", {}, most);
  }

  /**
   * Do something in the page after what was begun there before, and wait until it is at rest. In one of the user's that may
   * only be looked at nothing changes meanwhile: its boxes and its focus stay theirs.
   */
  step<T>(signal: AbortSignal, work: () => Promise<T>, consent = false): Promise<T> {
    const acts = !this.theirs();
    this.steps++;
    if (acts) this.acts++;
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
        if (been && acts) {
          await this.keepChoosers(true);
          await this.comeToFront();
        }
        this.consent = consent;
        this.went = false;
        this.since = this.stirs;
        this.opened = undefined;
        const [done] = await Promise.all([work(), this.ready]);
        await this.parsed().catch(() => {}); // it went elsewhere meanwhile
        await this.quiet.rest(AFTER, signal);
        return done;
      } finally {
        this.consent = false;
        if (this.ready && acts) await this.keepChoosers(false).catch(() => {});
        this.steps--;
        if (acts) this.acts--;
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
    const all = await this.frames.all();
    const [page] = all;
    if (!page) throw new Error(NOT_NOW);
    return { doc: page.loader, lines: await this.linesOf(page, all, refFor) };
  }

  /** The site that keys go to, when a frame of another one has the keyboard; else "". */
  async elsewhere(): Promise<string> {
    return (await this.keyboard()).site;
  }

  /** A click on a thing, in a step. */
  async click(thing: Thing): Promise<void> {
    await this.same(thing);
    const { kind, shut } = await this.world.on<Kind>(thing, KIND);
    if (shut === "disabled") throw new Error("It is disabled.");
    if (kind === "file") throw new Error(FILE);
    if (kind === "choice") throw new Error("This is a list to choose from: use browser_type with the words of the option.");
    await this.pressOn(thing);
  }

  /** Put a text into a field in place of what is there, choose an option, or set a date. Returns what is there now, if it is something else. */
  async type(thing: Thing, text: string): Promise<string> {
    await this.same(thing);
    const { kind, secret, shut } = await this.world.on<Kind>(thing, KIND);
    if (secret) throw new Error(SECRET);
    if (kind === "file") throw new Error(FILE);
    if (shut) throw new Error(shut === "disabled" ? "It is disabled." : "It can only be read.");
    if (kind === "other") throw new Error("Nothing can be typed into it.");
    if (kind !== "text") {
      await this.pointOf(thing).then(this.show, () => {}); // it need not be in sight for that
      this.mayGoOn();
      await this.world.on(thing, kind === "choice" ? CHOOSE : SET, text);
      return "";
    }
    await this.pressOn(thing);
    if (!(await this.world.on<boolean>(thing, TAKE))) throw new Error("The field does not take the keyboard.");
    // The click may have led to another field.
    if ((await this.keyboard()).secret) throw new Error(SECRET);
    this.mayGoOn();
    if (text) await this.send("Input.insertText", { text });
    else await this.strike("Delete");
    return this.world.on<string>(thing, DIFFERS, text).catch(() => ""); // the page went on by itself
  }

  /** Press a key, wherever the keyboard is in the page. */
  async strike(name: string): Promise<void> {
    const { events, writes } = keyFor(name);
    if (writes && (await this.keyboard()).secret) throw new Error(SECRET);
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
    const deltaY = Math.round(view.clientHeight * 0.85) * (down ? 1 : -1);
    await this.input("Input.dispatchMouseEvent", [{ type: "mouseWheel", x, y, deltaX: 0, deltaY }]);
    // A frame of another site draws by itself, and what is too much for it goes on to the page.
    const frame = thing && this.frames.get(thing.frame);
    if (frame?.session) await this.world.evaluate(SCROLLED, frame, FRAME).catch(() => {});
    return this.world.evaluate<[number, number]>(SCROLLED);
  }

  /** A click at a place of a picture, in its pixels, when that part of the page still looks as it did there. */
  async clickAt(shot: Shot, at: Place): Promise<void> {
    if (!sameAround(shot, await this.picture(), at))
      throw new Error("The page has changed or was scrolled since that screenshot. Take another.");
    const place = placeIn(shot, at);
    await this.nameless(place);
    await this.show(place);
    await this.press(place);
  }

  /** Throws when the place is of something that has a ref: the user is to read what is clicked. */
  private async nameless(place: Place): Promise<void> {
    let frame = (await this.frames.all())[0];
    let { x, y } = place;
    while (frame) {
      const { id, session, site } = frame;
      if (site) throw new Error(`That is in a frame of ${site}. Use a ref there, or open its address in a tab of your own.`);
      const params = { expression: elementAt(x, y), contextId: await this.world.idIn(id) };
      const { objectId } = (await this.send<Remote>("Runtime.evaluate", params, ANSWER, session)).result;
      if (!objectId) throw new Error("There is nothing at this place.");
      const { node } = await this.send<Described>("DOM.describeNode", { objectId }, ANSWER, session);
      const inner: FrameNow | undefined = node.frameId && FRAMED.test(node.nodeName) ? this.frames.get(node.frameId) : undefined;
      if (inner) {
        ({ x, y } = await this.world.call<Place>(objectId, INSIDE, session, [x, y]));
        frame = inner;
        continue;
      }
      const around = { backendNodeId: node.backendNodeId, fetchRelatives: true };
      const { nodes } = await this.send<{ nodes: AXNode[] }>("Accessibility.getPartialAXTree", around, ANSWER, session);
      const used = usedAround(nodes, node.backendNodeId);
      if (used) throw new Error(`That is the ${used.role} ${JSON.stringify(used.name)}: use its ref.`);
      return;
    }
  }

  /** Throws when nothing may be done in the page now: it is the user's, or they have done something there since the step began. */
  private mayGoOn(): void {
    if (this.theirs()) throw new Error(theirs(this.contents.getURL()));
    if (this.stirs !== this.since) throw new Error(STIRRED);
  }

  /** What can be seen of the page. */
  async picture(): Promise<Shot> {
    const { cssVisualViewport: v } = await this.send<{
      cssVisualViewport: Record<"pageX" | "pageY" | "clientWidth" | "clientHeight", number>;
    }>("Page.getLayoutMetrics");
    const dense = await this.world.evaluate<number>("devicePixelRatio");
    const scale = Math.min(1, WIDE / v.clientWidth) / (dense || 1);
    const clip = { x: v.pageX, y: v.pageY, width: v.clientWidth, height: v.clientHeight, scale };
    const of = [(await this.frames.all())[0]?.loader, v.pageX, v.pageY, v.clientWidth, v.clientHeight].join(" ");
    await this.world.evaluate(HIDDEN);
    try {
      // The debugger draws the page anew for a picture, which somebody who looks at it would see.
      const seen = this.unseen() ? null : await this.contents.capturePage();
      if (seen && !seen.isEmpty()) {
        const wide = await this.world.evaluate<number>("innerWidth");
        const image = seen.resize({ width: Math.round(Math.min(wide, WIDE)), quality: "best" });
        const { width, height } = image.getSize();
        return { data: image.toJPEG(QUALITY).toString("base64"), width, height, scale: width / wide, of };
      }
      const { data } = await this.send<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: QUALITY, clip });
      const { width, height } = nativeImage.createFromBuffer(Buffer.from(data, "base64")).getSize();
      return { data, width, height, scale: width / v.clientWidth, of };
    } finally {
      await this.world.evaluate(SHOWN).catch(() => {});
    }
  }

  private async begin(): Promise<void> {
    if (!this.bug.isAttached()) this.bug.attach("1.3");
    this.contents.setBackgroundThrottling(false);
    this.inFront = this.unseen() || !this.theirs();
    await Promise.all([...this.prepare(OPENING), this.send("Target.setAutoAttach", FOLLOW, OPENING), this.measure(OPENING)]);
  }

  /** What the page's process is told first, and that of each frame of another site. */
  private prepare(most: number, session?: string): Promise<unknown>[] {
    return [
      this.send("Page.enable", {}, most, session),
      // Only to know what is under way: nothing of it is kept.
      this.send("Network.enable", { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }, most, session),
      ...(this.inFront ? [this.focus(most, session)] : []),
    ];
  }

  /** Out of sight a page takes no input otherwise. */
  private focus(most: number, session?: string): Promise<unknown> {
    return this.send("Emulation.setFocusEmulationEnabled", { enabled: true }, most, session);
  }

  private async comeToFront(): Promise<void> {
    if (this.inFront) return;
    this.inFront = true;
    await Promise.all([this.focus(ANSWER), ...this.frames.others.map((s) => this.focus(ANSWER, s).catch(() => {}))]);
  }

  private keepChooser(enabled: boolean, session?: string): Promise<unknown> {
    return this.send("Page.setInterceptFileChooserDialog", { enabled }, ANSWER, session);
  }

  private async keepChoosers(enabled: boolean): Promise<void> {
    await Promise.all([this.keepChooser(enabled), ...this.frames.others.map((s) => this.keepChooser(enabled, s).catch(() => {}))]);
  }

  private async send<T = unknown>(method: string, params: Record<string, unknown> = {}, most = ANSWER, session?: string): Promise<T> {
    if (this.contents.isDestroyed()) throw new Error(NOT_NOW);
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(this.went ? UNKNOWN : "The page does not answer.")), most);
    });
    try {
      return (await Promise.race([this.bug.sendCommand(method, params, session), late])) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private hear(method: string, p: Record<string, unknown>, session: string): void {
    if (method === "Page.fileChooserOpened") this.notes.push(`The page asked for a file. ${FILE}`);
    this.frames.hear(method, p);
    this.quiet.hear(method, p, session);
  }

  private async parsed(): Promise<void> {
    const all = await this.frames.all();
    await Promise.all(
      all
        .filter((f) => !f.parent || f.session)
        .map(async (f) => {
          // The page itself may take its time; what is in it is not to hold it up for long.
          await this.world.evaluate(PARSED, f, f.parent ? FRAME : ANSWER).catch(() => {});
          this.quiet.arrived(f.loader, f.session);
        }),
    );
  }

  private answer = ({ kind, message }: Box): Answer => {
    if (!this.acts && !this.unseen()) return null;
    const ok = kind === "alert" || (kind === "confirm" && this.consent);
    const said = JSON.stringify(message.replace(/\s+/g, " ").slice(0, 300));
    this.notes.push(
      kind === "alert"
        ? `The page showed a message: ${said}`
        : `The page asked: ${said}. The answer was ${ok ? "OK" : "Cancel"}.${kind === "confirm" && !ok ? " To answer OK, click again with accept: true." : ""}`,
    );
    return { ok };
  };

  private async linesOf(at: FrameNow, all: readonly FrameNow[], refFor: (thing: Thing) => string): Promise<string[]> {
    const { id, loader, session, site, parent } = at;
    const tree = this.send<{ nodes: AXNode[] }>(
      "Accessibility.getFullAXTree",
      parent ? { frameId: id } : {},
      parent ? FRAME : ANSWER,
      session,
    );
    const { nodes } = await tree;
    const frames = new Map<number, string[]>();
    // One that goes while it is read, or does not answer, is said to be there and no more.
    for (const child of all.filter((f) => f.parent === id))
      await Promise.all([this.linesOf(child, all, refFor), this.world.ownerOf(child)]).then(
        ([lines, owner]) => frames.set(owner, lines),
        () => {},
      );
    const base = { frame: id, loader, ...(site && { site }) };
    const secrets = new Set<number>();
    await Promise.all(
      fieldsOf(nodes).map(async (node) => {
        // One that can't be looked at is not shown either.
        const kind = await this.world.on<Kind>({ ...base, node }, KIND).catch(() => null);
        if (kind?.secret !== false) secrets.add(node);
      }),
    );
    return outline(nodes, { frames, secret: (node) => secrets.has(node), refFor: (node, what) => refFor({ ...base, node, ...what }) });
  }

  /** Throws unless a thing is still what the agent was told, and the user has read: a page may give a button another meaning. */
  private async same(thing: Thing): Promise<void> {
    const there = (await this.frames.all()).find((f) => f.id === thing.frame && f.loader === thing.loader);
    if (!there) throw new Error(NOT_NOW);
    const params = { backendNodeId: thing.node, fetchRelatives: false };
    const { nodes } = await this.send<{ nodes: AXNode[] }>("Accessibility.getPartialAXTree", params, ANSWER, there.session).catch(() => ({
      nodes: [],
    }));
    const now = nodes[0] && namedOf(nodes[0]);
    if (now?.role !== thing.role || now.name !== thing.name)
      throw new Error("It is not there any more, or has become something else. Read the page again.");
  }

  /** The element that has the keyboard, whichever frame it is in: whether only the user may type there, and the site of a frame of another one. */
  private async keyboard(): Promise<{ secret: boolean; site: string }> {
    let frame: FrameNow | undefined = (await this.frames.all())[0];
    try {
      for (;;) {
        if (!frame) return { secret: true, site: "" };
        const { session, site = "" } = frame;
        const params = { expression: HOLDER, contextId: await this.world.idIn(frame.id) };
        const { objectId } = (await this.send<Remote>("Runtime.evaluate", params, ANSWER, session)).result;
        if (!objectId) return { secret: false, site };
        const { node } = await this.send<Described>("DOM.describeNode", { objectId }, ANSWER, session);
        // Where nobody can look, there may be anything.
        if (FRAMED.test(node.nodeName)) frame = this.frames.get(node.frameId ?? "");
        else return { secret: (await this.world.call<boolean>(objectId, IS_SECRET, session)) !== false, site };
      }
    } catch {
      return { secret: true, site: frame?.site ?? "" };
    }
  }

  /** Where a thing can be clicked, in the pixels of the page. */
  private async pointOf(thing: Thing): Promise<Place> {
    let frame = this.frames.get(thing.frame);
    await this.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: thing.node }, ANSWER, frame?.session).catch(() => {
      throw new Error("It has no place on the page where it can be clicked.");
    });
    let at = await this.world.on<Place>(thing, POINT);
    for (; frame?.parent; frame = this.frames.get(frame.parent))
      at = await this.world.on<Place>({ frame: frame.parent, node: await this.world.ownerOf(frame) }, OUTSIDE, at.x, at.y);
    return at;
  }

  private async pressOn(thing: Thing): Promise<void> {
    const at = await this.pointOf(thing);
    await this.show(at);
    // It may have moved while the pointer was on its way.
    const place = this.unseen() ? at : await this.pointOf(thing);
    const frame = this.frames.get(thing.frame);
    if (!frame?.session) return this.press(place);
    // Where the frame of another process stands is known elsewhere a little later than here. Until then a click is lost.
    for (let tries = 0; tries < TRIES; tries++) {
      const before = await this.world.evaluate<number>(PRESSED, frame);
      await this.press(place);
      // One that is gone has got it.
      if (await this.world.evaluate<boolean>(pressedSince(before), frame).catch(() => true)) return;
    }
    throw new Error("The click did not reach the frame. Read the page again.");
  }

  private async press({ x, y }: Place): Promise<void> {
    await this.world.evaluate(PRESSES).catch(() => {});
    await this.input("Input.dispatchMouseEvent", clickAt(x, y));
  }

  /** Bring the pointer to a place. Only who looks at the page has to wait for it. */
  private show = async ({ x, y }: Place): Promise<void> => {
    await this.world.evaluate(pointAt(x, y)).catch(() => {}); // a page without room for it is used all the same
    if (!this.unseen()) await new Promise((resolve) => setTimeout(resolve, MOVE_MS));
  };

  private async input(method: string, events: Record<string, unknown>[]): Promise<void> {
    this.mayGoOn();
    this.sending = true;
    this.went = true;
    try {
      for (const event of events) await this.send(method, event);
    } finally {
      this.sending = false;
    }
  }
}
