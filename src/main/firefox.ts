// The cookies of Firefox, which keeps them readable for the programs of its user. Read only when the user asks for it,
// from a copy, since Firefox may be running.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { cookieOf, type SiteCookie } from "./cookie-file.ts";

/** Where Firefox has its profiles. */
export function firefoxHome(platform = process.platform, env = process.env, home = os.homedir()): string {
  if (platform === "win32") return path.join(env.APPDATA ?? path.join(home, "AppData", "Roaming"), "Mozilla", "Firefox");
  if (platform === "darwin") return path.join(home, "Library", "Application Support", "Firefox");
  return path.join(home, ".mozilla", "firefox");
}

const STORE = "cookies.sqlite";

/** The profiles that have cookies, the one used last first, each with its name and folder. */
export function profilesOf(home: string): { name: string; dir: string }[] {
  let list: string;
  try {
    list = fs.readFileSync(path.join(home, "profiles.ini"), "utf8");
  } catch {
    return [];
  }
  return list
    .split(/^\s*\[/m)
    .filter((part) => /^Profile\d+\]/.test(part))
    .flatMap((part) => {
      const at = /^Path=(.+?)\s*$/m.exec(part)?.[1];
      if (!at) return [];
      const dir = /^IsRelative=0/m.test(part) ? at : path.join(home, at);
      const used = fs.statSync(path.join(dir, STORE), { throwIfNoEntry: false })?.mtimeMs;
      return used ? [{ name: /^Name=(.+?)\s*$/m.exec(part)?.[1] ?? path.basename(dir), dir, used }] : [];
    })
    .sort((a, b) => b.used - a.used)
    .map(({ name, dir }) => ({ name, dir }));
}

const SAME = [undefined, "lax", "strict"] as const;

/** All cookies of a profile, but not those of its containers, which are other sign-ins on the same sites. */
export function cookiesOf(profile: string): SiteCookie[] {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "studio-cookies-"));
  try {
    // The newest ones are still in the log beside it.
    for (const end of ["", "-wal"])
      if (fs.existsSync(path.join(profile, STORE + end))) fs.copyFileSync(path.join(profile, STORE + end), path.join(copy, STORE + end));
    const db = new DatabaseSync(path.join(copy, STORE));
    try {
      const rows = db
        .prepare("SELECT name, value, host, path, expiry, isSecure, isHttpOnly, sameSite FROM moz_cookies WHERE originAttributes = ''")
        .all();
      return rows.flatMap((r) => {
        // Newer versions write milliseconds.
        const until = Number(r.expiry) > 1e11 ? Number(r.expiry) / 1000 : Number(r.expiry);
        const sameSite = SAME[Number(r.sameSite)];
        return (
          cookieOf({
            name: String(r.name),
            value: String(r.value),
            domain: String(r.host),
            path: String(r.path),
            secure: !!r.isSecure,
            httpOnly: !!r.isHttpOnly,
            until,
            ...(sameSite && { sameSite }),
          }) ?? []
        );
      });
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
}
