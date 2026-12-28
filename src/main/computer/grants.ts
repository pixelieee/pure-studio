// Which programs a task may use: the user is asked once about each, and it ends with the task, or when the program was
// not used for a while. A no counts until the end of the turn, so that the agent does not ask again and again.
import type { Permissions } from "./library.ts";

/** So long a program stays allowed without being used, in ms. */
const UNUSED = 2 * 3_600_000;

export class Grants {
  private readonly levels = new Map<string, { level: "look" | "act"; used: number }>();
  private readonly refused = new Set<string>();

  /** By the keys of the programs, as the library wants them. */
  now(): Permissions {
    for (const [key, { used }] of this.levels) if (Date.now() - used > UNUSED) this.levels.delete(key);
    return new Map([...this.levels].map(([key, { level }]) => [key, level]));
  }

  allow(key: string, level: "look" | "act"): void {
    this.levels.set(key, { level, used: Date.now() });
  }

  used(key: string): void {
    const one = this.levels.get(key);
    if (one) one.used = Date.now();
  }

  refuse(key: string): void {
    this.refused.add(key);
  }

  isRefused = (key: string): boolean => this.refused.has(key);

  turnOver(): void {
    this.refused.clear();
  }
}
