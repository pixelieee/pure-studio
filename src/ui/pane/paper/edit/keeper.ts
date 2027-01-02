// Keeps an edited document in its file: a moment after the last change, and never over what somebody else wrote meanwhile. One thing
// is done after the other, so that what it reads is never older than what it wrote.
import type { Kept } from "../../../../shared/bridge.ts";

/** In ms after the last change. */
const SOON = 600;

/** What is in the way: `changed`: the file is another one now; `gone`; `shut`: it can't be written. */
export type Trouble = Exclude<Kept, "saved"> | "shut" | null;

export interface Files {
  /** The text of the file now; null when there is none. */
  read: () => Promise<string | null>;
  write: (was: string, text: string) => Promise<Kept>;
}

/** Where the text is that the user has before him. */
export interface Sheet {
  text: () => string;
  take: (text: string) => void;
}

export class Keeper {
  /** The text as it is in the file, as far as one knows. */
  #base: string;
  #turn: Promise<void> = Promise.resolve();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #trouble: Trouble = null;
  readonly #files: Files;
  readonly #editor: Sheet;
  readonly #tell: (trouble: Trouble) => void;

  constructor(base: string, files: Files, editor: Sheet, tell: (trouble: Trouble) => void) {
    this.#base = base;
    this.#files = files;
    this.#editor = editor;
    this.#tell = tell;
  }

  get trouble(): Trouble {
    return this.#trouble;
  }

  /** The text that is known to be in the file. */
  get base(): string {
    return this.#base;
  }

  changed(): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.keep(), SOON);
  }

  /** Writes at once what is not written yet. */
  keep(): Promise<void> {
    clearTimeout(this.#timer);
    return this.#next(async () => {
      // Whose text is to stay is for the user to say first.
      if (this.#trouble === "changed" || this.#trouble === "gone") return;
      await this.#write();
    });
  }

  /** The file may be another one now. What was not touched here follows it. */
  look(): Promise<void> {
    return this.#next(async () => {
      const now = await this.#files.read().catch(() => null);
      if (now === this.#base) return;
      if (now === null) this.#says("gone");
      else if (this.#editor.text() === this.#base) this.#follow(now);
      else if (this.#editor.text() === now) this.#settled(now);
      else this.#says("changed");
    });
  }

  /** The user's word on a file that changed: `theirs`, or else what stands here. */
  choose(theirs: boolean): Promise<void> {
    return this.#next(async () => {
      const now = await this.#files.read().catch(() => null);
      if (now === null) return this.#says("gone");
      if (theirs) return this.#follow(now);
      this.#base = now;
      await this.#write();
    });
  }

  #next(what: () => Promise<void>): Promise<void> {
    this.#turn = this.#turn.then(what);
    return this.#turn;
  }

  #says(trouble: Trouble): void {
    this.#trouble = trouble;
    this.#tell(trouble);
  }

  #settled(text: string): void {
    this.#base = text;
    if (this.#trouble) this.#says(null);
  }

  #follow(text: string): void {
    this.#settled(text);
    this.#editor.take(text);
  }

  async #write(): Promise<void> {
    const text = this.#editor.text();
    if (text === this.#base) return this.#settled(text);
    const kept = await this.#files.write(this.#base, text).catch(() => "shut" as const);
    if (kept === "saved") this.#settled(text);
    else this.#says(kept);
  }
}
