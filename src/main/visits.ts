// The web addresses that were opened last, in a file of the app's own. Only those that somebody asked for and that opened:
// where a page leads by itself, as a sign-in does, is not noted.
import fs from "node:fs";
import { isWeb } from "../shared/address.ts";
import type { Visit } from "../shared/bridge.ts";

const MOST = 50;
const LONGEST = 2000;

/** From anything that a file may hold. */
function checkVisits(v: unknown): Visit[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((one: { url?: unknown; title?: unknown } | null) => ({ url: one?.url, title: one?.title }))
    .filter((one): one is Visit => typeof one.url === "string" && isWeb(one.url) && typeof one.title === "string")
    .slice(0, MOST);
}

export class Visits {
  readonly #file: string;
  #all: Visit[] | undefined;

  constructor(file: string) {
    this.#file = file;
  }

  /** The last one first. */
  list(): Visit[] {
    if (!this.#all) {
      try {
        this.#all = checkVisits(JSON.parse(fs.readFileSync(this.#file, "utf8")));
      } catch {
        this.#all = [];
      }
    }
    return this.#all;
  }

  /** It is the last one now; the title it had stays until it says another. */
  add(url: string): void {
    if (url.length > LONGEST) return;
    const old = this.list().find((v) => v.url === url);
    this.#keep([old ?? { url, title: "" }, ...this.list().filter((v) => v !== old)].slice(0, MOST));
  }

  name(url: string, title: string): void {
    const old = this.list().find((v) => v.url === url);
    if (old && title && old.title !== title) this.#keep(this.list().map((v) => (v === old ? { url, title } : v)));
  }

  clear(): void {
    this.#all = [];
    fs.rmSync(this.#file, { force: true });
  }

  /** A list that can't be written serves this run only. */
  #keep(all: Visit[]): void {
    this.#all = all;
    try {
      fs.writeFileSync(this.#file, JSON.stringify(all));
    } catch {}
  }
}
