// Snapshots are kept from one run of the app to the next, and go when nothing has needed them for a while.
import fs from "node:fs";
import path from "node:path";

/** So long, in ms, a snapshot can be counted on. */
const KEPT = 30 * 24 * 60 * 60 * 1000;
/** So many files are looked at at once. */
const AT_ONCE = 50;

/**
 * Delete what is older from the folder of `Snapshots`. Git gives an object that it would write again the time of now, so
 * what a newer snapshot shares with an old one stays.
 */
export async function forgetOld(dir: string, now = Date.now()): Promise<void> {
  const found = await fs.promises.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  const files = found.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
  for (let i = 0; i < files.length; i += AT_ONCE)
    await Promise.allSettled(
      files.slice(i, i + AT_ONCE).map(async (file) => {
        if (now - (await fs.promises.stat(file)).mtimeMs > KEPT) await fs.promises.rm(file, { force: true });
      }),
    );
}
