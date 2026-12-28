// Finds what is at a place of a page and what has its keyboard, also when that is in a frame, or in one inside of that.
import type { FrameNow, Frames, Send } from "./frames.ts";
import { type AXNode, usedAround } from "./outline.ts";
import { at as elementAt, HOLDER, INSIDE, SECRET as IS_SECRET } from "./scripts.ts";
import type { Secrets } from "./secrets.ts";
import type { Remote, World } from "./world.ts";

interface Place {
  x: number;
  y: number;
}
interface Described {
  node: { nodeName: string; backendNodeId: number; frameId?: string };
}
/** Elements that hold a frame. */
const FRAMED = /^(i?frame|object|embed)$/i;

export class Finder {
  private readonly send: Send;
  private readonly frames: Frames;
  private readonly world: World;
  private readonly secrets: Secrets;

  constructor(send: Send, frames: Frames, world: World, secrets: Secrets) {
    this.send = send;
    this.frames = frames;
    this.world = world;
    this.secrets = secrets;
  }

  /** Throws when the place is of something that has a ref: the user is to read what is clicked. */
  async nameless(place: Place): Promise<void> {
    let frame = (await this.frames.all())[0];
    let { x, y } = place;
    while (frame) {
      const { id, session, site } = frame;
      if (site) throw new Error(`That is in a frame of ${site}. Use a ref there, or open its address in a tab of your own.`);
      const params = { expression: elementAt(x, y), contextId: await this.world.idIn(id) };
      const { objectId } = (await this.send<Remote>("Runtime.evaluate", params, session)).result;
      if (!objectId) throw new Error("There is nothing at this place.");
      const { node } = await this.send<Described>("DOM.describeNode", { objectId }, session);
      const inner: FrameNow | undefined = node.frameId && FRAMED.test(node.nodeName) ? this.frames.get(node.frameId) : undefined;
      if (inner) {
        ({ x, y } = await this.world.call<Place>(objectId, INSIDE, session, [x, y]));
        frame = inner;
        continue;
      }
      const around = { backendNodeId: node.backendNodeId, fetchRelatives: true };
      const { nodes } = await this.send<{ nodes: AXNode[] }>("Accessibility.getPartialAXTree", around, session);
      const used = usedAround(nodes, node.backendNodeId);
      if (used) throw new Error(`That is the ${used.role} ${JSON.stringify(used.name)}: use its ref.`);
      return;
    }
  }

  /** The element that has the keyboard, whichever frame it is in: whether only the user may type there, and the site of a frame of another one. */
  async keyboard(): Promise<{ secret: boolean; site: string }> {
    let frame: FrameNow | undefined = (await this.frames.all())[0];
    try {
      for (;;) {
        if (!frame) return { secret: true, site: "" };
        const { session, site = "" } = frame;
        const params = { expression: HOLDER, contextId: await this.world.idIn(frame.id) };
        const { objectId } = (await this.send<Remote>("Runtime.evaluate", params, session)).result;
        if (!objectId) return { secret: false, site };
        const { node } = await this.send<Described>("DOM.describeNode", { objectId }, session);
        // Where nobody can look, there may be anything.
        if (FRAMED.test(node.nodeName)) frame = this.frames.get(node.frameId ?? "");
        else {
          const secret = (await this.world.call<boolean>(objectId, IS_SECRET, session)) !== false;
          return { secret: secret || this.secrets.wasSecret(frame.id, node.backendNodeId), site };
        }
      }
    } catch {
      return { secret: true, site: frame?.site ?? "" };
    }
  }
}
