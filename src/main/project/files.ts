// The files of a project, for looking at: one folder's list, one file's content. Nothing outside the project is
// touched, whatever the path says and wherever a link leads.
import fs from "node:fs";
import path from "node:path";
import type { FileContent, Folder } from "../../shared/bridge.ts";
import { gitIn } from "./git.ts";

/** Entries of one folder shown at most; the rest is only counted. */
const MOST = 1000;
export const MAX_TEXT = 1024 * 1024;
const MAX_PICTURE = 10 * 1024 * 1024;
const PICTURES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
};

const inside = (root: string, file: string): boolean => {
  const way = path.relative(root, file);
  return way !== ".." && !way.startsWith(`..${path.sep}`) && !path.isAbsolute(way);
};

/**
 * How a message names a file or folder: by its path in the project, or by its whole path when it lies elsewhere or there
 * is no project (""). A folder ends with a "/".
 */
export function nameOf(project: string, place: string): string {
  const name = (project && inside(project, place) ? path.relative(project, place) || "." : place).split(path.sep).join("/");
  return fs.statSync(place, { throwIfNoEntry: false })?.isDirectory() ? `${name}/` : name;
}

/**
 * The real path of something in a project. Throws when it lies outside, or a link on the way leads outside. The words
 * of the path are checked first, so that a path to another machine is never even looked up.
 */
export async function placeIn(project: string, file: string): Promise<string> {
  const place = path.resolve(project, file);
  if (!inside(path.resolve(project), place)) throw new Error("not in this project");
  const [root, real] = await Promise.all([fs.promises.realpath(project), fs.promises.realpath(place)]);
  if (!inside(root, real)) throw new Error("not in this project");
  return real;
}

/** What git ignores among names of a folder. Nothing where there is no repository, or no git. */
async function ignored(dir: string, names: string[]): Promise<Set<string>> {
  if (!names.length) return new Set();
  try {
    // Behind "./" every name is taken as it is. An exit code of 1 says that none is ignored.
    const input = names.map((n) => `./${n}\0`).join("");
    const out = await gitIn(dir)(["check-ignore", "-z", "--stdin"], { okay: 1, input });
    return new Set(out.split("\0").map((n) => n.slice(2)));
  } catch {
    return new Set();
  }
}

/** A folder of a project ("" is the project itself): folders first, without links, and without what git ignores. */
export async function listFolder(project: string, dir: string): Promise<Folder> {
  const place = await placeIn(project, dir);
  const found = (await fs.promises.readdir(place, { withFileTypes: true })).filter(
    (e) => e.name !== ".git" && (e.isDirectory() || e.isFile()),
  );
  const out = await ignored(
    place,
    found.map((e) => e.name),
  );
  const entries = found
    .filter((e) => !out.has(e.name))
    .map((e) => ({ name: e.name, folder: e.isDirectory() }))
    .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { entries: entries.slice(0, MOST), more: Math.max(0, entries.length - MOST) };
}

/** Text in the encoding its first bytes name, else UTF-8. What is neither may be a table that Excel has saved in Chinese. */
export function textOf(bytes: Buffer): string {
  const [a, b] = bytes;
  const wide = a === 0xff && b === 0xfe ? "utf-16le" : a === 0xfe && b === 0xff ? "utf-16be" : null;
  const as = (encoding: string, fatal: boolean) => new TextDecoder(encoding, { fatal }).decode(bytes).replaceAll("\r\n", "\n");
  if (wide) return as(wide, false);
  for (const encoding of ["utf-8", "gb18030"])
    try {
      return as(encoding, true);
    } catch {
      // The next one, then.
    }
  return as("utf-8", false);
}

/** A file of a project, as it can be shown. */
export async function readFile(project: string, file: string): Promise<FileContent> {
  let place: string;
  try {
    place = await placeIn(project, file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { kind: "gone" };
    throw e;
  }
  const stat = await fs.promises.stat(place);
  if (!stat.isFile()) throw new Error("not a file");
  const { size } = stat;
  const type = PICTURES[path.extname(place).toLowerCase()];
  if (size > (type ? MAX_PICTURE : MAX_TEXT)) return { kind: "big", size };
  const bytes = await fs.promises.readFile(place);
  if (type) return { kind: "picture", url: `data:${type};base64,${bytes.toString("base64")}` };
  const text = textOf(bytes);
  // As git tells them apart: text has no zero in its first part.
  return text.slice(0, 8000).includes("\0") ? { kind: "binary", size } : { kind: "text", text };
}
