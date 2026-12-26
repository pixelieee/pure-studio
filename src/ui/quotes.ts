// Quotes in a message: a Markdown quote at its head, written when it is sent and read when it is shown.

/** A message with its quotes before it, as it is sent. After it where it names a skill: pure looks for that at the start. */
export function withQuotes(quotes: readonly string[], text: string): string {
  const quoted = quotes.map((q) => q.replace(/^/gm, "> "));
  return (text.startsWith("/skill:") ? [text, ...quoted] : [...quoted, text]).filter(Boolean).join("\n\n");
}

/** The quotes at the head of a message, and what follows them. */
export function quotesOf(message: string): { quotes: string[]; text: string } {
  const quotes: string[] = [];
  let rest = message;
  for (let m = /^(?:> ?.*(?:\n|$))+/.exec(rest); m; m = /^(?:> ?.*(?:\n|$))+/.exec(rest)) {
    quotes.push(m[0].trimEnd().replace(/^> ?/gm, ""));
    rest = rest.slice(m[0].length).replace(/^\n+/, "");
  }
  return { quotes, text: rest };
}
