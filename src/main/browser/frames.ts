// The frames of a page, also those of other sites: Chromium keeps these in processes of their own, and each such process
// has its own line to the debugger, a session. Whoever asks about a frame need not know where it lives.
import { hostOf } from "../../shared/address.ts";

/** A frame as it is now. */
export interface FrameNow {
  id: string;
  /** The document in it. */
  loader: string;
  /** The frame it stands in; none for the page itself. */
  parent?: string;
  /** Where its process is asked; none for that of the page. */
  session?: string;
  /** The site it is of, when that is not the page's: "https://pay.example.com". */
  site?: string;
}
interface Tree {
  frame: { id: string; loaderId: string; parentId?: string; url: string };
  childFrames?: Tree[];
}
/** Ask Chromium for something: of the page's process, or of the one with this session. `most`: how long it may take, in ms. */
export type Send = <T = unknown>(method: string, params?: Record<string, unknown>, session?: string, most?: number) => Promise<T>;

/** Has Chromium tell of the frames in other processes than the one that is asked (Target.setAutoAttach). */
export const FOLLOW = { autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: "iframe" }] };
/** So deep frames of other sites may stand in each other. */
const DEEP = 5;

export class Frames {
  private readonly send: Send;
  /** What each process is told once, before anything is asked of it. */
  private readonly prepare: (session: string) => Promise<unknown>[];
  private readonly sessions = new Map<string, Promise<unknown>>();
  private known = new Map<string, FrameNow>();

  constructor(send: Send, prepare: (session: string) => Promise<unknown>[]) {
    this.send = send;
    this.prepare = prepare;
  }

  /** What Chromium says of its processes. */
  hear(method: string, params: Record<string, unknown>): void {
    const session = String(params.sessionId);
    if (method === "Target.detachedFromTarget") this.sessions.delete(session);
    // One that is gone again before it was told is no loss.
    if (method === "Target.attachedToTarget")
      this.sessions.set(session, Promise.allSettled([...this.prepare(session), this.send("Target.setAutoAttach", FOLLOW, session)]));
  }

  /** The processes beside that of the page. */
  get others(): string[] {
    return [...this.sessions.keys()];
  }

  forget(): void {
    this.sessions.clear();
    this.known.clear();
  }

  /** All frames as they are now, each after the one it stands in. The first is the page itself. */
  async all(): Promise<FrameNow[]> {
    // A frame that is told may hold another.
    for (let n = -1, deep = 0; n !== this.sessions.size && deep < DEEP; deep++) {
      n = this.sessions.size;
      await Promise.all(this.sessions.values());
    }
    const treeOf = (session?: string) => this.send<{ frameTree: Tree }>("Page.getFrameTree", {}, session);
    const [main, ...others] = await Promise.all([
      treeOf(),
      ...this.others.map((session) =>
        treeOf(session).then(
          ({ frameTree }) => ({ frameTree, session }),
          () => null, // gone meanwhile
        ),
      ),
    ]);
    const known = new Map<string, FrameNow>();
    const own = originOf(main.frameTree.frame.url);
    const add = ({ frame, childFrames = [] }: Tree, session?: string): void => {
      const { id, loaderId: loader, parentId: parent, url } = frame;
      // What a page writes into a frame itself is of the page's site.
      const at = originOf(url) || (parent && (known.get(parent)?.site ?? own)) || own;
      known.set(id, { id, loader, ...(parent && { parent }), ...(session && { session }), ...(at !== own && { site: at }) });
      for (const child of childFrames) add(child, session);
    };
    add(main.frameTree);
    // Each once the frame around it is known.
    let left = others.filter((o) => o !== null);
    for (let n = -1; left.length !== n; ) {
      n = left.length;
      left = left.filter((o) => {
        const parent = o.frameTree.frame.parentId;
        if (!parent || !known.has(parent)) return true;
        add(o.frameTree, o.session);
        return false;
      });
    }
    this.known = known;
    return [...known.values()];
  }

  /** A frame as it was when `all` was asked last. */
  get(id: string): FrameNow | undefined {
    return this.known.get(id);
  }
}

const originOf = (url: string): string => (hostOf(url) ? new URL(url).origin : "");
