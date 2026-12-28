// The world of our own beside the scripts of each frame, where our functions (scripts.ts) run: a page can't reach it.
import type { FrameNow, Frames, Send } from "./frames.ts";
import type { Found } from "./scripts.ts";
import { NOT_NOW } from "./why-not.ts";

/** What a script gives back: a value, or a thing that stays in the page. */
export interface Remote {
  result: { value?: unknown; objectId?: string };
  exceptionDetails?: { text: string };
}
type Arg = string | number;

export class World {
  private readonly send: Send;
  private readonly frames: Frames;

  constructor(send: Send, frames: Frames) {
    this.send = send;
    this.frames = frames;
  }

  /** The name of the world in a frame. */
  async idIn(frameId: string): Promise<number> {
    const { session } = this.frames.get(frameId) ?? {};
    const params = { frameId, worldName: "studio" };
    return (await this.send<{ executionContextId: number }>("Page.createIsolatedWorld", params, session)).executionContextId;
  }

  /** Run one of our functions on a node of a frame. */
  async on<T>(at: { frame: string; node: number }, script: string, ...args: Arg[]): Promise<T> {
    const session = this.frames.get(at.frame)?.session;
    const params = { backendNodeId: at.node, executionContextId: await this.idIn(at.frame) };
    const { object } = await this.send<{ object: { objectId: string } }>("DOM.resolveNode", params, session);
    return this.call(object.objectId, script, session, args);
  }

  /** The same on a thing that a script gave back. */
  async call<T>(objectId: string, script: string, session?: string, args: Arg[] = []): Promise<T> {
    const { result, exceptionDetails } = await this.send<Remote>(
      "Runtime.callFunctionOn",
      { objectId, functionDeclaration: script, arguments: args.map((value) => ({ value })), returnByValue: true, awaitPromise: true },
      session,
    );
    if (exceptionDetails) throw new Error("It can't be used.");
    const found = result.value as Found<T>;
    if (typeof found === "object" && found && "problem" in found) throw new Error(found.problem);
    return found as T;
  }

  /** The value of one of our expressions in the document of a frame, or in the page's own. `most`: how long that may take, in ms. */
  async evaluate<T>(expression: string, frame?: FrameNow, most?: number): Promise<T> {
    const at = frame ?? (await this.frames.all())[0];
    if (!at) throw new Error(NOT_NOW);
    const params = { expression, contextId: await this.idIn(at.id), returnByValue: true, awaitPromise: true };
    return (await this.send<Remote>("Runtime.evaluate", params, at.session, most)).result.value as T;
  }

  /** The element that holds a frame, as a node of the document around it. */
  async ownerOf({ id, parent = "" }: FrameNow): Promise<number> {
    const { session } = this.frames.get(parent) ?? {};
    return (await this.send<{ backendNodeId: number }>("DOM.getFrameOwner", { frameId: id }, session)).backendNodeId;
  }
}
