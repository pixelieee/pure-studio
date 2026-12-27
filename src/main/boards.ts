// The boards of the conversations, each in a file of the app's own, by the name of the conversation.
import fs from "node:fs/promises";
import path from "node:path";
import { type Board, boardFrom } from "../shared/board.ts";

export class Boards {
  private readonly dir: string;
  /** One write after the other: the last one stays. */
  private last: Promise<void> = Promise.resolve();

  constructor(dir: string) {
    this.dir = dir;
  }

  private file(session: string): string {
    if (!/^[\w-]{1,80}$/.test(session)) throw new Error("expected the name of a conversation");
    return path.join(this.dir, `${session}.json`);
  }

  async read(session: string): Promise<Board> {
    const text = await fs.readFile(this.file(session), "utf8").catch(() => "[]");
    try {
      return boardFrom(JSON.parse(text));
    } catch {
      return [];
    }
  }

  /** An empty one leaves no file. */
  keep(session: string, given: unknown): Promise<void> {
    const file = this.file(session);
    const board = boardFrom(given);
    const write = async () => {
      if (!board.length) return fs.rm(file, { force: true });
      await fs.mkdir(this.dir, { recursive: true });
      await fs.writeFile(`${file}.new`, JSON.stringify(board));
      await fs.rename(`${file}.new`, file);
    };
    this.last = this.last.then(write, write);
    return this.last;
  }
}
