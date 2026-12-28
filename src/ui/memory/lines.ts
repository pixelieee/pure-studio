// The lines of a memory file as people read them. Pure.

/** What a line says, and the day it was written down, without the marks around them. A line that the user wrote may have no day. */
export function saidIn(line: string): { text: string; day: string } {
  const [, day = "", text = ""] = /^\s*(?:[-*]\s+)?(?:(\d{4}-\d\d-\d\d):\s*)?(.*)$/.exec(line) ?? [];
  return { text: text.trimEnd(), day };
}

/** The lines that say something, as they stand in the file. */
export const linesOf = (text: string): string[] => text.split(/\r?\n/).filter((line) => saidIn(line).text);

/** From this part of the room on, how much of it is taken is worth a word. */
const FULL = 0.8;

/** How full a file is, in percent; 0 while that does not matter. More than 100: the end of it is not used. */
export const fullness = (bytes: number, limit: number): number => (bytes >= limit * FULL ? Math.round((bytes / limit) * 100) : 0);
