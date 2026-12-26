// Text the user decides about, with every character in sight. Pure.

/**
 * What shows nothing by itself, turns the direction of the text, or is a blank that a shell does not take for a space.
 * An emoji's own selector stays with it, and so does the wide space of Chinese and Japanese text.
 */
const UNSEEN = /(?<!\p{Emoji})\ufe0f|(?![\ufe0f \u3000\t\n])[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/gu;

/** A character as it is written in code. */
const written = (ch: string): string => ({ "\n": "\\n", "\r": "\\r" })[ch] ?? `\\u{${ch.codePointAt(0)!.toString(16)}}`;

/** Text of several lines, with what can't be seen written out. */
export const exact = (text: string): string => text.replace(UNSEEN, written);

/** The same on one line, so that no part of it passes for a line of its own. */
export const exactLine = (text: string): string => exact(text).replaceAll("\n", written);
