// Writes back a text of the project that the user changed in the pane. Only over the text that it was made from: what somebody else
// wrote meanwhile is never lost. Each line keeps its own end, as Windows and Linux have different ones.
import fs from "node:fs";
import type { Kept } from "../../shared/bridge.ts";
import { MAX_TEXT, placeIn, textOf } from "./files.ts";

const MARK = Buffer.from([0xef, 0xbb, 0xbf]);

/** Whether it is the text that its bytes are written from: one in another encoding would come out as another file. */
const isPlain = (bytes: Buffer): boolean => {
  const plain = bytes.subarray(0, 3).equals(MARK) ? bytes.subarray(3) : bytes;
  return Buffer.from(plain.toString("utf8")).equals(plain);
};

/** `text` with the ends of the lines that `was` has: those of its own where a line stayed, and else what most have. */
export function endedAs(was: string, text: string): string {
  const old = was.split("\n");
  const now = text.split("\n");
  const bare = (line: string) => line.replace(/\r$/, "");
  const windows = was.split("\r\n").length - 1;
  const end = windows * 2 > old.length - 1 ? "\r" : "";
  let head = 0;
  while (head < old.length - 1 && head < now.length - 1 && bare(old[head]!) === now[head]) head++;
  let tail = 0;
  while (tail < old.length - head - 1 && tail < now.length - head - 1 && bare(old.at(-1 - tail)!) === now.at(-1 - tail)) tail++;
  const middle = now.slice(head, now.length - tail).map((line, i, all) => (tail === 0 && i === all.length - 1 ? line : line + end));
  return [...old.slice(0, head), ...middle, ...(tail ? old.slice(-tail) : [])].join("\n");
}

/** `was`: the text as it was read. */
export async function writeText(project: string, file: string, was: string, text: string): Promise<Kept> {
  if (Buffer.byteLength(text) > MAX_TEXT) throw new Error("too long");
  let handle: fs.promises.FileHandle;
  try {
    // In its place: it stays the same file for links, for its rights and for who watches it.
    handle = await fs.promises.open(await placeIn(project, file), "r+");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return "gone";
    throw e;
  }
  try {
    const bytes = await handle.readFile();
    if (!isPlain(bytes)) throw new Error("another encoding");
    if (textOf(bytes) !== was) return "changed";
    const marked = bytes.subarray(0, 3).equals(MARK);
    const next = Buffer.from(endedAs(bytes.toString("utf8", marked ? 3 : 0), text));
    const all = marked ? Buffer.concat([MARK, next]) : next;
    await handle.write(all, 0, all.length, 0);
    await handle.truncate(all.length);
    return "saved";
  } finally {
    await handle.close();
  }
}
