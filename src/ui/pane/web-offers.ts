// Which addresses a new web page offers, by what is written in its address.
import { addressOf, shortOf } from "../../shared/address.ts";
import type { LocalServer, Visit } from "../../shared/bridge.ts";
import type { Word } from "../words.ts";

/** So many of each. */
const MOST = 5;

export interface Offered {
  url: string;
  name: string;
  /** Beside the name, in grey. */
  about: string;
}
export type Offers = { title: Word; icon: "term" | "web"; rows: Offered[] }[];

/** Where Enter leads. Words are no address, but may be in the title of one; a number is a port of this computer. */
export function meantBy(written: string, rows: Offered[]): string | null {
  const text = written.trim();
  if (!text) return null;
  const port = /^\d+$/.test(text) ? addressOf(`:${text}`) : null;
  return addressOf(text) ?? rows.find((r) => r.url === port)?.url ?? rows[0]?.url ?? port;
}

/** `written`: only what has these letters. */
export function offersOf(servers: LocalServer[], visits: Visit[], written: string): Offers {
  const letters = written.trim().toLowerCase();
  const fits = (o: Offered) => `${o.url} ${o.name} ${o.about}`.toLowerCase().includes(letters);
  const opened = visits
    .map(({ url, title }) => ({ url, name: title || shortOf(url), about: title ? shortOf(url) : "" }))
    .filter(fits)
    .slice(0, MOST);
  const running = servers
    // Once is enough.
    .filter((s) => !opened.some((o) => o.url === s.url))
    .map(({ url, program }) => {
      const title = visits.find((v) => v.url === url)?.title;
      return { url, name: title || shortOf(url), about: title ? shortOf(url) : program };
    })
    .filter(fits)
    .slice(0, MOST);
  const groups: Offers = [
    { title: "最近打开", icon: "web", rows: opened },
    // Below, as the system takes its time to tell them: nothing moves when they come.
    { title: "本机服务", icon: "term", rows: running },
  ];
  return groups.filter((g) => g.rows.length);
}
