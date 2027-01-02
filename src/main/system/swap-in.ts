// Puts a file that is written in full in the place of another one. Windows refuses that as long as another program reads the old
// one, such as a virus scanner or a backup: that takes moments, so it is tried again.
import fs from "node:fs";
import { setTimeout as rest } from "node:timers/promises";

const TAKEN = new Set(["EPERM", "EACCES", "EBUSY"]);
/** How long to wait before the next time, in ms: two and a half seconds together. */
const WAITS = [10, 20, 40, 80, 160, 320, 640, 1280];
/** Where nothing else goes on meanwhile, a third of a second. */
const SHORT = WAITS.slice(0, 5);

const isTaken = (e: unknown): boolean => process.platform === "win32" && TAKEN.has((e as NodeJS.ErrnoException).code ?? "");

/** `<file>.new` becomes `file`. Throws when it can't; then both are still there. */
export async function swapIn(file: string): Promise<void> {
  for (const wait of WAITS) {
    try {
      return await fs.promises.rename(`${file}.new`, file);
    } catch (e) {
      if (!isTaken(e)) throw e;
      await rest(wait);
    }
  }
  await fs.promises.rename(`${file}.new`, file);
}

/** The same at once, for what has to be written before anything else happens. */
export function swapInNow(file: string): void {
  for (const wait of SHORT) {
    try {
      fs.renameSync(`${file}.new`, file);
      return;
    } catch (e) {
      if (!isTaken(e)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
    }
  }
  fs.renameSync(`${file}.new`, file);
}
