// Which part of a thought that goes on is laid out, so that a long one costs no more than a short one. Pure.

/** A long thought is laid out from a line after so many letters on, and from the next one so many letters later. */
const LEAF = 4000;

/** Where what is laid out begins: always after a whole line, so that no line above breaks anew with each word. */
export function leafOf(text: string): number {
  for (let at = Math.floor(text.length / LEAF) * LEAF - LEAF; at > 0; at -= LEAF) {
    const line = text.indexOf("\n", at);
    if (line >= 0 && line < at + LEAF) return line + 1;
  }
  return 0;
}
