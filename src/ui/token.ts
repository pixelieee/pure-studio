// What is being typed in the message box that a list can finish: "@" and a part of a file's path.

export interface Token {
  /** Where its sign stands in the text. */
  start: number;
  /** What is typed after the sign, up to the caret. */
  text: string;
}

/**
 * The token that ends at the caret. Its sign begins a word: Chinese is written without spaces, so it may also stand
 * right after a Chinese character. In an address or a path it is a sign like any other.
 */
export function tokenAt(text: string, caret: number): Token | null {
  const typed = /(?:^|[^\w.+/-])@([^\s@"]*)$/.exec(text.slice(0, caret))?.[1];
  return typed === undefined ? null : { start: caret - typed.length - 1, text: typed };
}

/** Where the word of a token ends, with a space after it: all of it makes way for what is chosen. */
export const endOf = (text: string, { start, text: typed }: Token): number => {
  const from = start + 1 + typed.length;
  return from + /^[\w./\\-]*\s?/.exec(text.slice(from))![0].length;
};

/** A file as it stands in a message. The agent reads it as text, and the file with its own tool. */
export const mention = (file: string): string => (/\s/.test(file) ? `@"${file}"` : `@${file}`);
