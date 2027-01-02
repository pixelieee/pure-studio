// The comments on the board of each conversation, each in a file of the app's own. The window and the agent both tell what they do to them,
// and what stands here is what both have done.
import fs from "node:fs/promises";
import path from "node:path";
import { after, type Comment, type CommentDeed, commentsFrom } from "../../shared/comments.ts";
import { setAside } from "../system/json-file.ts";
import { swapIn } from "../system/swap-in.ts";
import type { Whose } from "./board-store.ts";

export class Comments {
  private readonly dir: string;
  /** Of conversations that are not saved yet, by their tasks. */
  private readonly nameless = new Map<string, readonly Comment[]>();
  /** One after the other: each finds what the one before has left. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(dir: string) {
    this.dir = dir;
  }

  read(whose: Whose): Promise<readonly Comment[]> {
    return this.turn(() => this.now(whose));
  }

  /** What is asked for, by what is there then. Gives what is there afterwards. */
  change(whose: Whose, f: (all: readonly Comment[]) => readonly CommentDeed[]): Promise<readonly Comment[]> {
    return this.turn(async () => {
      const was = await this.now(whose);
      const is = f(was).reduce(after, was);
      if (is !== was) await this.write(whose, is);
      return is;
    });
  }

  private turn<T>(f: () => Promise<T>): Promise<T> {
    const done = this.last.then(f);
    this.last = done.catch(() => {});
    return done;
  }

  private file(session: string): string {
    if (!/^[\w-]{1,80}$/.test(session)) throw new Error("expected the name of a conversation");
    return path.join(this.dir, `${session}.json`);
  }

  private async now({ task, session }: Whose): Promise<readonly Comment[]> {
    const early = this.nameless.get(task);
    if (!session) return early ?? [];
    if (early) {
      // It has a name by now.
      this.nameless.delete(task);
      await this.write({ task, session }, early);
      return early;
    }
    const file = this.file(session);
    const text = await fs.readFile(file, "utf8").catch((e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return "[]";
      throw e;
    });
    try {
      return commentsFrom(JSON.parse(text));
    } catch {
      setAside(file);
      throw new Error(`The file of these comments is damaged. It was kept as ${file}.old, and there are none now.`);
    }
  }

  private async write({ task, session }: Whose, all: readonly Comment[]): Promise<void> {
    if (!session) return void this.nameless.set(task, all);
    const file = this.file(session);
    if (!all.length) return fs.rm(file, { force: true });
    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(`${file}.new`, JSON.stringify(all));
    await swapIn(file);
  }
}
