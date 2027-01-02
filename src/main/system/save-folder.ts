// Several files that the window saves at once: a new folder in one that the user has picked.
import fs from "node:fs/promises";
import path from "node:path";
import { fileName } from "../../shared/file-names.ts";
import { message, text } from "./input-checks.ts";

const MOST = 500;

const plain = (v: unknown): string => {
  const name = text(v);
  if (fileName(name) !== name) throw new Error("expected a name");
  return name;
};

/** Makes the folder in `into` and gives its path. One of that name that is there stays as it is: the new one has a number. */
export async function saveFolder(into: string, name: unknown, files: unknown): Promise<string> {
  const called = plain(name);
  if (!Array.isArray(files) || !files.length || files.length > MOST) throw new Error("expected files");
  const all = files.map(message).map((f) => {
    if (typeof f.data !== "string" && !(f.data instanceof Uint8Array)) throw new Error("expected what is in the file");
    return { name: plain(f.name), data: f.data };
  });
  for (let n = 1; ; n++) {
    const dir = path.join(into, n === 1 ? called : `${called} ${n}`);
    try {
      await fs.mkdir(dir);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST" && n < 1000) continue;
      throw e;
    }
    for (const f of all) await fs.writeFile(path.join(dir, f.name), f.data, { flag: "wx" });
    return dir;
  }
}
