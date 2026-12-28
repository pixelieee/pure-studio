// Quotes in a message: each a Markdown quote with what the user says about it below, written when the message is sent
// and read when it is shown.

/** Words of the conversation, and the user's comment on them ("" for none). */
export interface Quote {
  text: string;
  words: string;
}

/**
 * A message with its quotes before it, as it is sent. After it where it names a skill: pure looks for that at the start.
 */
export function withQuotes(quotes: readonly Quote[], text: string): string {
  const quoted = quotes.flatMap((q) => [q.text.replace(/^/gm, "> "), q.words]);
  return (text.startsWith("/skill:") ? [text, ...quoted] : [...quoted, text]).filter(Boolean).join("\n\n");
}

/** A Markdown quote where a paragraph may begin. */
const QUOTED = /(?<=^|\n\n)>.*(?:\n>.*)*/g;

/**
 * The parts of a message as they stand in it: quoted words, and what is said below them. Only a message that begins
 * with a quote or a skill has quotes; in any other one the user wrote the signs themselves.
 */
export function partsOf(message: string): { quoted: boolean; text: string }[] {
  if (!/^(> |\/skill:)/.test(message)) return [{ quoted: false, text: message }];
  const parts: { quoted: boolean; text: string }[] = [];
  const say = (text: string) => text.trim() && parts.push({ quoted: false, text: text.replace(/^\n+|\n+$/g, "") });
  let from = 0;
  for (const m of message.matchAll(QUOTED)) {
    say(message.slice(from, m.index));
    parts.push({ quoted: true, text: m[0].replace(/^> ?/gm, "").trimEnd() });
    from = m.index + m[0].length;
  }
  say(message.slice(from));
  return parts;
}

/** What the user wrote in a message, without what they quoted. */
export const unquoted = (message: string): string =>
  partsOf(message)
    .filter((p) => !p.quoted)
    .map((p) => p.text)
    .join("\n");
