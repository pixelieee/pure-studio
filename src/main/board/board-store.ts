// The boards of the conversations, each in a file of the app's own, by the name of the conversation. One that is not saved
// yet has no name: its board is known by its task, and only as long as the app runs.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { type Board, type BoardChange, boardFrom, changed } from "../../shared/board.ts";
import { setAside } from "../system/json-file.ts";
import { swapIn } from "../system/swap-in.ts";

/** Whose board it is. `session`: the name of the conversation, once it has one. */
export interface Whose {
  task: string;
  session: string | null;
}

/** `byHand`: the pages whose HTML the user has changed since the agent wrote or read it, each with a mark of what the agent knows.
 *  In the file it stands at the page, as `known`; the window has no use for it. */
interface Kept {
  board: Board;
  byHand: ReadonlyMap<string, string>;
}

const markOf = (html: string): string => createHash("sha256").update(html).digest("hex").slice(0, 16);

/** What the agent does not know of a board that the user has changed. One that is as the agent knows it again is no longer changed. A page
 *  that shows the program of another one follows that. */
function changedByHand(was: Kept, board: Board): Kept {
  const before = new Map(was.board.map((s) => [s.id, s]));
  const byHand = board.flatMap((s): [string, string][] => {
    const old = before.get(s.id);
    if (s.kind !== "page" || s.of !== undefined || old?.kind !== "page") return [];
    const known = was.byHand.get(s.id) ?? markOf(old.html);
    return markOf(s.html) === known ? [] : [[s.id, known]];
  });
  return { board, byHand: new Map(byHand) };
}

export class Boards {
  private readonly dir: string;
  private readonly nameless = new Map<string, Kept>();
  /** One after the other: each finds what the one before has left. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(dir: string) {
    this.dir = dir;
  }

  read(whose: Whose): Promise<Board> {
    return this.after(whose, async () => (await this.now(whose)).board);
  }

  /** What the agent is shown, which pages were changed by hand since it last saw them, and the HTML of `page`, which it knows from now on. */
  show(whose: Whose, page?: string): Promise<{ board: Board; byHand: ReadonlySet<string> }> {
    return this.after(whose, async () => {
      const { board, byHand } = await this.now(whose);
      if (page !== undefined && byHand.has(page))
        await this.write(whose, { board, byHand: new Map([...byHand].filter(([id]) => id !== page)) });
      return { board, byHand: new Set(byHand.keys()) };
    });
  }

  /** From the window. An empty one leaves no file. Nothing is written over a board that can't be read. */
  keep(whose: Whose, given: unknown): Promise<void> {
    return this.after(whose, async () => {
      await this.write(whose, changedByHand(await this.now(whose), boardFrom(given)));
    });
  }

  /** The agent changes what is there now. `f` is told which pages were changed by hand since it last saw them. Gives the result. */
  edit(
    whose: Whose,
    f: (board: Board, byHand: ReadonlySet<string>) => BoardChange,
  ): Promise<{ board: Board; byHand: ReadonlySet<string> }> {
    return this.after(whose, async () => {
      const is = await this.now(whose);
      const board = changed(is.board, f(is.board, new Set(is.byHand.keys())));
      const byHand = new Map([...is.byHand].filter(([id]) => board.some((s) => s.id === id && s.kind === "page" && s.of === undefined)));
      await this.write(whose, { board, byHand });
      return { board, byHand: new Set(byHand.keys()) };
    });
  }

  private async after<T>(whose: Whose, f: () => Promise<T>): Promise<T> {
    const done = this.last.then(async () => {
      const before = whose.session && this.nameless.get(whose.task);
      if (before) {
        // It has a name by now, and what was drawn until then goes under it.
        this.nameless.delete(whose.task);
        await this.write(whose, before);
      }
      return f();
    });
    this.last = done.catch(() => {});
    return done;
  }

  private file(session: string): string {
    if (!/^[\w-]{1,80}$/.test(session)) throw new Error("expected the name of a conversation");
    return path.join(this.dir, `${session}.json`);
  }

  private async now({ task, session }: Whose): Promise<Kept> {
    if (!session) return this.nameless.get(task) ?? { board: [], byHand: new Map() };
    const file = this.file(session);
    // One that is there and can't be read now is not an empty one.
    const text = await fs.readFile(file, "utf8").catch((e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return "[]";
      throw e;
    });
    let given: unknown;
    try {
      given = JSON.parse(text);
    } catch {
      setAside(file);
      throw new Error(`The file of this board is damaged. It was kept as ${file}.old, and the board begins empty.`);
    }
    const board = boardFrom(given);
    const known = new Map((Array.isArray(given) ? given : []).map((s) => [s?.id, s?.known]));
    return { board, byHand: new Map(board.flatMap(({ id }) => (typeof known.get(id) === "string" ? [[id, known.get(id)]] : []))) };
  }

  private async write({ task, session }: Whose, is: Kept): Promise<void> {
    if (!session) return void this.nameless.set(task, is);
    const { board, byHand } = is;
    const file = this.file(session);
    if (!board.length) return fs.rm(file, { force: true });
    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(`${file}.new`, JSON.stringify(board.map((s) => ({ ...s, known: byHand.get(s.id) }))));
    await swapIn(file);
  }
}
