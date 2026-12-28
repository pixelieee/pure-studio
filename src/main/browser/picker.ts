// Lets the user point at something in a page: Chromium outlines what is under the pointer, over the page and not in it, and
// says what was clicked. What is then told of it is for a model, so passwords stay out as everywhere (secrets.ts).
import type { NativeImage, WebContents } from "electron";
import { type Picked, pickedText } from "../../shared/picked.ts";
import type { Frames, Send } from "./frames.ts";
import { type AXNode, namedOf } from "./outline.ts";
import { DETAILS, type Details, PARTS } from "./pick-scripts.ts";
import type { Secrets } from "./secrets.ts";
import type { Box } from "./shot.ts";
import type { TakesOut } from "./taken-out.ts";
import type { World } from "./world.ts";

/** Longest side of the picture, in px, what is seen around the thing, and the longest that is waited for it, in ms. */
const LARGE = 800;
const AROUND = 8;
const PATIENCE = 2500;
/** So long, in ms, an agent that needs the page waits for the user to point; and after that the next click is still not the page's. */
const WAITS = 30_000;
const AFTER = 1000;
/** What the window is told when that was too long. */
export const TAKEN = "The agent needs the page.";
const NO_PARTS: { names: string[]; file: string } = { names: [], file: "" };

const rgba = (r: number, g: number, b: number, a: number) => ({ r, g, b, a });
/** The accent of the window. */
const LOOKS = {
  showInfo: true,
  showStyles: false,
  showAccessibilityInfo: false,
  contentColor: rgba(37, 131, 247, 0.16),
  paddingColor: rgba(37, 131, 247, 0.16),
  borderColor: rgba(37, 131, 247, 0.9),
};

interface Node {
  id: number;
  /** Where its process is asked; none for that of the page. */
  session: string | undefined;
}

export class Picker {
  private readonly send: Send;
  private readonly frames: Frames;
  private readonly world: World;
  private readonly secrets: Secrets;
  private readonly hides: () => TakesOut;
  private found: ((node: Node | null) => void) | undefined;
  /** Chromium does not take the clicks yet, or not any more, and they are still not meant for the page. */
  private shut = false;
  /** An agent waited too long. */
  private taken = false;
  private waiting: (() => void)[] = [];

  constructor(contents: WebContents, send: Send, frames: Frames, world: World, secrets: Secrets, hides: () => TakesOut) {
    this.send = send;
    this.frames = frames;
    this.world = world;
    this.secrets = secrets;
    this.hides = hides;
    contents.on("before-mouse-event", (e, { type }) => {
      if (this.shut && (type === "mouseDown" || type === "mouseUp")) e.preventDefault();
    });
  }

  /** Whether the next click in the page is meant to point. */
  get on(): boolean {
    return !!this.found;
  }

  /** The user points at nothing. */
  end(): void {
    this.found?.(null);
  }

  /** Resolves when nobody points any more, or `signal` ends the waiting. */
  async over(signal: AbortSignal, waits = WAITS): Promise<void> {
    if (!this.on) return;
    const late = AbortSignal.timeout(waits);
    const either = AbortSignal.any([signal, late]);
    await new Promise<void>((resolve) => {
      this.waiting.push(resolve);
      either.addEventListener("abort", () => resolve(), { once: true });
    });
    if (!this.on || signal.aborted) return;
    this.taken = true;
    this.end();
    setTimeout(() => (this.shut = this.on && this.shut), AFTER);
  }

  hear(method: string, p: Record<string, unknown>, session: string): void {
    if (method === "Overlay.inspectNodeRequested") this.found?.({ id: Number(p.backendNodeId), session: session || undefined });
    if (method === "Overlay.inspectModeCanceled") this.end();
  }

  /** `step` does something in the page once it is ready for that; `take` takes a picture of all that is seen, covered. Null when nothing is picked. */
  async pick(step: <T>(work: () => Promise<T>) => Promise<T>, take: () => Promise<NativeImage | null>): Promise<Picked | null> {
    this.end();
    this.taken = false;
    this.shut = true;
    const node = await new Promise<Node | null>((resolve) => {
      const mine = (n: Node | null) => {
        if (this.found === mine) this.found = undefined;
        this.shut = !!n || this.taken;
        for (const go of this.waiting.splice(0)) go();
        resolve(n);
      };
      this.found = mine;
      // The page may still be on its way to rest: what comes of this is not waited for.
      step(async () => {
        if (this.found === mine) await this.turn(true);
        if (this.found === mine) this.shut = false;
        if (this.found !== mine && !this.on) await this.turn(false);
      }).catch(() => mine(null));
    });
    if (!this.on) await this.turn(false).catch(() => {});
    if (!node && this.taken) throw new Error(TAKEN);
    if (!node) return null;
    try {
      return await step(() => this.tell(node, take));
    } finally {
      this.shut = this.on && this.shut;
    }
  }

  private async turn(on: boolean): Promise<void> {
    await Promise.all(
      [undefined, ...this.frames.others].map(async (session) => {
        try {
          if (on) {
            await this.send("DOM.enable", {}, session);
            await this.send("Overlay.enable", {}, session);
          }
          await this.send("Overlay.setInspectMode", { mode: on ? "searchForNode" : "none", highlightConfig: LOOKS }, session);
          if (!on) {
            await this.send("Overlay.disable", {}, session);
            await this.send("DOM.disable", {}, session);
          }
        } catch (e) {
          // A frame that has gone is no loss.
          if (!session) throw e;
        }
      }),
    );
  }

  private async tell({ id: node, session }: Node, take: () => Promise<NativeImage | null>): Promise<Picked> {
    const all = (await this.frames.all()).filter((f) => f.session === session);
    // Only the frame that it is in knows the node.
    let about: Details | undefined;
    for (const f of all) about ??= await this.world.on<Details>({ frame: f.id, node }, DETAILS).catch(() => undefined);
    if (!about) throw new Error("It is not there any more.");
    const [role, parts, box] = await Promise.all([this.nameOf(node, session), this.partsOf(node, session), this.boxOf(node, session)]);
    const { tag, host, secret } = about;
    const picture = secret || !box ? null : await this.cut(box, take);
    // The words of a list, or of a whole page, are no name.
    const called = secret ? "" : role.name ? role.name.slice(0, 40) : about.text.slice(0, 16);
    const text = pickedText(`<${tag}>${called && ` "${called}"`}${host && ` · ${host}`}`, [
      ["page", about.at],
      ["selector", about.selector],
      ["role", `${role.role}${secret ? " for a password or code: what is in it is not told" : role.name && ` "${role.name}"`}`],
      ["component", parts.names.join(" < ")],
      ["source", parts.file],
      ["box", box ? `${Math.round(box.width)}×${Math.round(box.height)} px at ${Math.round(box.x)}, ${Math.round(box.y)}` : ""],
      ["styles", about.styles],
      ["text", about.text],
      ["html", about.html],
    ]);
    const seen = box && (await this.world.evaluate<[number, number]>("[innerWidth, innerHeight]").catch(() => null));
    const at = seen && { x: box.x / seen[0], y: box.y / seen[1], width: box.width / seen[0], height: box.height / seen[1] };
    return { text: this.hides().from(text), ...(picture && { picture }), ...(at && { at }) };
  }

  private async nameOf(backendNodeId: number, session?: string): Promise<{ role: string; name: string }> {
    const { nodes } = await this.send<{ nodes: AXNode[] }>(
      "Accessibility.getPartialAXTree",
      { backendNodeId, fetchRelatives: false },
      session,
    ).catch(() => ({ nodes: [] }));
    return nodes[0] && !nodes[0].ignored ? namedOf(nodes[0]) : { role: "", name: "" };
  }

  private async partsOf(backendNodeId: number, session?: string): Promise<typeof NO_PARTS> {
    try {
      const { object } = await this.send<{ object: { objectId: string } }>("DOM.resolveNode", { backendNodeId }, session);
      return await this.world.call<typeof NO_PARTS>(object.objectId, PARTS, session);
    } catch {
      return NO_PARTS;
    }
  }

  /** In the pixels of the page's window; null for what has no place there. */
  private async boxOf(backendNodeId: number, session?: string): Promise<Box | null> {
    try {
      const { model } = await this.send<{ model: { border: number[] } }>("DOM.getBoxModel", { backendNodeId }, session);
      return (await this.secrets.inPage([model.border], session))[0] ?? null;
    } catch {
      return null;
    }
  }

  /** The thing and a little around it. Without a picture the rest is still told. */
  private async cut({ x, y, width, height }: Box, take: () => Promise<NativeImage | null>): Promise<Uint8Array | null> {
    const late = new Promise<null>((resolve) => setTimeout(resolve, PATIENCE, null).unref());
    const image = await Promise.race([take(), late]).catch(() => null);
    if (!image || image.isEmpty()) return null;
    const { width: wide, height: high } = image.getSize();
    const scale = wide / (await this.world.evaluate<number>("innerWidth"));
    const [left, top] = [x, y].map((v) => Math.max(0, Math.floor((v - AROUND) * scale))) as [number, number];
    const [right, bottom] = [
      Math.min(wide, Math.ceil((x + width + AROUND) * scale)),
      Math.min(high, Math.ceil((y + height + AROUND) * scale)),
    ];
    if (right <= left || bottom <= top) return null;
    const part = image.crop({ x: left, y: top, width: right - left, height: bottom - top });
    const large = Math.max(right - left, bottom - top) / LARGE;
    return (large > 1 ? part.resize({ width: Math.round((right - left) / large), quality: "best" }) : part).toPNG();
  }
}
