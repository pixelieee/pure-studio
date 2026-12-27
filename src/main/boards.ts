// The boards of the conversations, each in a file of the app's own, by the name of the conversation. One that is not saved
// yet has no name: its board is known by its task, and only as long as the app runs.
import fs from "node:fs/promises";
import path from "node:path";
import { type Board, type BoardChange, boardFrom, changed } from "../shared/board.ts";

/** Whose board it is. `session`: the name of the conversation, once it has one. */
export interface Whose {
  task: string;
  session: string | null;
}

export class Boards {
  private readonly dir: string;
  private readonly nameless = new Map<string, Board>();
  /** One after the other: each finds what the one before has left. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(dir: string) {
    this.dir = dir;
  }

  read(whose: Whose): Promise<Board> {
    return this.after(whose, () => this.now(whose));
  }

  /** From the window. An empty one leaves no file. */
  keep(whose: Whose, given: unknown): Promise<void> {
    return this.after(whose, () => this.write(whose, boardFrom(given)));
  }

  /** Change what is there now, and give the result. */
  edit(whose: Whose, f: (board: Board) => BoardChange): Promise<Board> {
    return this.after(whose, async () => {
      const board = await this.now(whose);
      const next = changed(board, f(board));
      await this.write(whose, next);
      return next;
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

  private async now({ task, session }: Whose): Promise<Board> {
    if (!session) return this.nameless.get(task) ?? [];
    const text = await fs.readFile(this.file(session), "utf8").catch(() => "[]");
    try {
      return boardFrom(JSON.parse(text));
    } catch {
      return [];
    }
  }

  private async write({ task, session }: Whose, board: Board): Promise<void> {
    if (!session) return void this.nameless.set(task, board);
    const file = this.file(session);
    if (!board.length) return fs.rm(file, { force: true });
    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(`${file}.new`, JSON.stringify(board));
    await fs.rename(`${file}.new`, file);
  }
}
