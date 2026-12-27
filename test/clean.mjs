// Removes what a test made on the disk.
import fs from "node:fs";

/**
 * Remove folders with all that is in them. On Windows a program that has just ended may hold one for a while: what is still
 * held then stays in the temporary folder, as it says nothing about what was tested.
 */
export function clean(...dirs) {
  for (const dir of dirs)
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 100 });
    } catch (e) {
      if (!["EBUSY", "ENOTEMPTY", "EPERM"].includes(e.code)) throw e;
    }
}
