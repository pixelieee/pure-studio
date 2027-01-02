// Bringing the user's sign-ins from another browser into the web pages of the pane. What was read stays in this process:
// the window hears the names of the sites, and says which of them the user chose.
import type { Session } from "electron";
import type { BroughtIn, SignInSite } from "../../shared/bridge.ts";
import type { SiteCookie } from "./cookie-file.ts";

/** Each cookie with its site: the shortest host above it that has cookies too, so "a.example.com" is with "example.com". */
export function bySite(cookies: readonly SiteCookie[], now: number): Map<string, SiteCookie[]> {
  const alive = cookies.filter((c) => !c.until || c.until * 1000 > now);
  const wide = new Set(alive.filter((c) => c.wide || !c.host.startsWith("www.")).map((c) => c.host));
  const siteOf = (host: string): string => {
    const parts = host.replace(/^www\./, "").split(".");
    // Never a name of one part, such as "com".
    for (let n = Math.min(2, parts.length); n < parts.length; n++)
      if (wide.has(parts.slice(-n).join("."))) return parts.slice(-n).join(".");
    return parts.join(".");
  };
  const sites = new Map<string, SiteCookie[]>();
  for (const c of alive) {
    const site = siteOf(c.host);
    const has = sites.get(site);
    if (has) has.push(c);
    else sites.set(site, [c]);
  }
  return sites;
}

/** As Electron takes it. Without `domain` it is for that host alone. */
export function detailsOf(c: SiteCookie): Electron.CookiesSetDetails {
  // A page would lose one that is for every site but not only for safe connections.
  const sameSite = c.sameSite === "no_restriction" && !c.secure ? undefined : c.sameSite;
  return {
    url: `http${c.secure ? "s" : ""}://${c.host}${c.path}`,
    name: c.name,
    value: c.value,
    path: c.path,
    secure: c.secure,
    httpOnly: c.httpOnly,
    ...(c.wide && { domain: `.${c.host}` }),
    ...(c.until && { expirationDate: c.until }),
    ...(sameSite && { sameSite }),
  };
}

export class SignIns {
  private read = new Map<string, SiteCookie[]>();

  /** Hold what was read until the user has chosen, and name its sites. */
  hold(cookies: readonly SiteCookie[]): SignInSite[] {
    this.read = bySite(cookies, Date.now());
    return [...this.read].map(([site, list]) => ({ site, count: list.length })).sort((a, b) => (a.site < b.site ? -1 : 1));
  }

  drop(): void {
    this.read = new Map();
  }

  /** Give the pages the cookies of these sites, and forget all the others. */
  async bring(sites: readonly string[], to: Session): Promise<BroughtIn> {
    const chosen = sites.flatMap((s) => (this.read.has(s) ? [{ site: s, cookies: this.read.get(s)! }] : []));
    this.drop();
    const went = await Promise.all(
      chosen.map(async ({ site, cookies }) => {
        const each = await Promise.allSettled(cookies.map((c) => to.cookies.set(detailsOf(c))));
        return { site, whole: each.every((r) => r.status === "fulfilled") };
      }),
    );
    await to.cookies.flushStore();
    return { sites: went.length, partly: went.filter((w) => !w.whole).map((w) => w.site) };
  }
}
