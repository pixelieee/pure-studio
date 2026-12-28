// What of a page a model is not to see: the fields for passwords and codes, those that this app has filled in, and every
// place where a page shows a password that it was given. It tells which these are, and where they stand in a picture.
import type { FrameNow, Frames, Send } from "./frames.ts";
import { INSET_OF, isSecret, type Kind } from "./scripts.ts";
import type { Box } from "./shot.ts";
import type { TakesOut } from "./taken-out.ts";
import type { World } from "./world.ts";

/** Texts are places in `strings`, and nodes places in the lists of their document. */
interface Snapshot {
  strings: string[];
  documents: {
    frameId: number;
    nodes: Record<"nodeName" | "backendNodeId", number[]> & { attributes: number[][]; inputValue: Rare; textValue: Rare };
    layout: { nodeIndex: number[]; text: number[] };
  }[];
}
interface Rare {
  index: number[];
  value: number[];
}
/** What was found out about a field, or done to it. */
interface Known {
  secret: boolean;
  filled: boolean;
}

/** Around a place that is covered, in px, as letters may stand out of their box. */
const EDGE = 2;

export class Secrets {
  private readonly send: Send;
  private readonly frames: Frames;
  private readonly world: World;
  private readonly hides: () => TakesOut;
  /** By frame, document and node: a page may turn a field for a password into one for text. */
  private readonly known = new Map<string, Known>();

  /** `hides`: the passwords that no model is to see. */
  constructor(send: Send, frames: Frames, world: World, hides: () => TakesOut) {
    this.send = send;
    this.frames = frames;
    this.world = world;
    this.hides = hides;
  }

  /** Why the value of a field is not told, now that it was looked at: null when nobody could. "" when it is told. */
  see(frame: string, node: number, kind: Pick<Kind, "secret" | "empty"> | null): "" | "secret" | "filled" {
    const was = this.known.get(this.keyOf(frame, node));
    const secret = !kind || kind.secret || !!was?.secret;
    if (secret) this.known.set(this.keyOf(frame, node), { secret, filled: !!was?.filled });
    if (was?.filled && !kind?.empty) return "filled";
    return secret ? "secret" : "";
  }

  /** Whether a field was one for a password or a code before. */
  wasSecret(frame: string, node: number): boolean {
    return !!this.known.get(this.keyOf(frame, node))?.secret;
  }

  /** The app fills in this field, or the agent writes something of its own there. */
  writes(frame: string, node: number, field: Known): void {
    this.known.set(this.keyOf(frame, node), field);
  }

  private keyOf = (frame: string, node: number): string => `${frame} ${this.frames.get(frame)?.loader} ${node}`;

  /** Where all of it is in the page's window now. */
  async boxes(): Promise<Box[]> {
    const all = await this.frames.all();
    const found = await Promise.all(
      [undefined, ...this.frames.others].map((session) =>
        this.boxesIn(all, session).catch((e) => {
          // A frame that has gone has nothing in the picture.
          if (session && !this.frames.others.includes(session)) return [];
          throw e;
        }),
      ),
    );
    return found.flat();
  }

  private async boxesIn(all: readonly FrameNow[], session?: string): Promise<Box[]> {
    const nodes = this.hiddenIn(await this.send<Snapshot>("DOMSnapshot.captureSnapshot", { computedStyles: [] }, session));
    const places = await Promise.all(
      nodes.map((backendNodeId) =>
        this.send<{ quads: number[][] }>("DOM.getContentQuads", { backendNodeId }, session).then(
          (r) => r.quads,
          () => [], // it is not drawn
        ),
      ),
    );
    const boxes = await this.inPage(places.flat(), session, all);
    return boxes.map((b) => ({ x: b.x - EDGE, y: b.y - EDGE, width: b.width + 2 * EDGE, height: b.height + 2 * EDGE }));
  }

  /** Places that a process told, in the pixels of the page's window. */
  async inPage(quads: readonly number[][], session = "", known?: readonly FrameNow[]): Promise<Box[]> {
    let boxes = quads.map((quad): Box => {
      const [xs, ys] = [0, 1].map((odd) => quad.filter((_, i) => i % 2 === odd)) as [number[], number[]];
      const [x, y] = [Math.min(...xs), Math.min(...ys)];
      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    });
    if (!session || !boxes.length) return boxes;
    const all = known ?? (await this.frames.all());
    // Another process knows the places in its own part of the page only.
    const by = (id = "") => all.find((f) => f.id === id);
    let frame = all.find((f) => f.session === session && by(f.parent)?.session !== session);
    for (; frame?.parent; frame = by(frame.parent)) {
      const at = { frame: frame.parent, node: await this.world.ownerOf(frame) };
      const f = await this.world.on<Record<"x" | "y" | "sx" | "sy", number>>(at, INSET_OF);
      boxes = boxes.map((b) => ({ x: f.x + b.x * f.sx, y: f.y + b.y * f.sy, width: b.width * f.sx, height: b.height * f.sy }));
    }
    return boxes;
  }

  /** The nodes that are such a field, or show a part of a password. */
  private hiddenIn({ strings, documents }: Snapshot): number[] {
    const { find } = this.hides();
    const text = (i = -1) => strings[i] ?? "";
    const has = (s: string) => find(s).length > 0;
    return documents.flatMap(({ frameId, nodes, layout }) => {
      const values = new Map([nodes.inputValue, nodes.textValue].flatMap(({ index, value }) => index.map((n, i) => [n, text(value[i])])));
      const attribute = (n: number, name: string) => {
        const all = nodes.attributes[n] ?? [];
        const at = all.findIndex((k, i) => i % 2 === 0 && text(k).toLowerCase() === name);
        return at < 0 ? "" : text(all[at + 1]);
      };
      const isField = (n: number) => /^(input|textarea)$/i.test(text(nodes.nodeName[n]));
      const isHidden = (n: number) =>
        isSecret(attribute(n, "type"), attribute(n, "autocomplete"), attribute(n, "name"), attribute(n, "id")) ||
        this.known.has(this.keyOf(text(frameId), nodes.backendNodeId[n]!)) ||
        has(values.get(n) ?? "") ||
        has(attribute(n, "placeholder"));
      const out = new Set(layout.nodeIndex.filter((n) => isField(n) && isHidden(n)));
      // It may be written in several elements: they are read as one text.
      let line = "";
      const parts = layout.nodeIndex.map((n, i) => {
        const from = line.length;
        line += text(layout.text[i]);
        return { n, from, to: line.length };
      });
      for (const [from, to] of find(line)) for (const p of parts) if (p.from < to && p.to > from) out.add(p.n);
      return [...out].map((n) => nodes.backendNodeId[n]!);
    });
  }
}
