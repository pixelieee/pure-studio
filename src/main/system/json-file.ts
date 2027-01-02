// Small files of the app's own, as JSON: swapped in whole, and one that is damaged is kept beside the new one.
import fs from "node:fs";
import { swapInNow } from "./swap-in.ts";

/** Keep a damaged file as `<file>.old`, so that what is written next does not take its place. */
export function setAside(file: string): void {
  try {
    fs.renameSync(file, `${file}.old`);
  } catch {} // it can't be moved, so it can't be written over either
}

/** What a file holds. Undefined when there is none, or it is damaged; that one is set aside. */
export function readJson(file: string): unknown {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    setAside(file);
    return undefined;
  }
}

/** Throws when it can't be written; the file that was there is whole then. */
export function writeJson(file: string, value: unknown): void {
  fs.writeFileSync(`${file}.new`, JSON.stringify(value, null, 2));
  swapInNow(file);
}
