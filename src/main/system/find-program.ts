// Finds a program on PATH. Windows looks in the working folder first, which here is the user's project; we never do.
import fs from "node:fs";
import path from "node:path";

/** The full path of a program, or null. Only absolute folders of PATH count. Windows does not care how PATH is written. */
export function onPath(
  name: string,
  platform: string = process.platform,
  env: Record<string, string | undefined> = process.env,
  exists: (file: string) => boolean = fs.existsSync,
): string | null {
  const win = platform === "win32";
  const { delimiter, isAbsolute, join } = win ? path.win32 : path.posix;
  const dirs = Object.entries(env).find(([k]) => (win ? k.toUpperCase() : k) === "PATH")?.[1] ?? "";
  const files = dirs
    .split(delimiter)
    .map((d) => d.replace(/^"|"$/g, ""))
    .filter((d) => isAbsolute(d))
    .map((d) => join(d, win ? `${name}.exe` : name));
  return files.find(exists) ?? null;
}
