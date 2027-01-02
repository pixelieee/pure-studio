// What a page of the board shows once its scripts have run, in words for the agent that made it: it can't look itself.

/** One page that was run. */
export interface Seen {
  id: string;
  /** What its scripts reported as gone wrong, each with the line of its source where that is known. */
  errors: readonly string[];
  /** The text that is to be seen on it. */
  text: string;
  /** It was never there to be looked at. */
  stuck: boolean;
}

/** So many errors of a page are told, each once; and so many characters of text, of all pages together. */
const MOST_ERRORS = 5;
const MOST_TEXT = 3000;

/** Whether running it can show more than its HTML says. */
export const runs = (html: string): boolean => /<script\b|\sonload\s*=/i.test(html);

/** An error with the line of `html` that it is about, as written there: nobody counts lines. */
export function errorOf(message: string, line: number, html: string): string {
  const source = html.split("\n")[line - 1]?.trim() ?? "";
  const said = message.replace(/\s+/g, " ").trim().slice(0, 300);
  return source ? `${said} At: ${source.length > 160 ? `${source.slice(0, 160)}…` : source}` : said;
}

/** All of them in words, the errors first. */
export function seenTold(seen: readonly Seen[]): string {
  const each = Math.floor(MOST_TEXT / Math.max(seen.length, 1));
  return seen
    .map(({ id, errors, text, stuck }) => {
      const once = [...new Set(errors)];
      const wrong = once.slice(0, MOST_ERRORS).map((e) => `\n- ${e}`);
      const more = once.length > MOST_ERRORS ? `\n- and ${once.length - MOST_ERRORS} more` : "";
      const amiss = once.length ? ` Errors:${wrong.join("")}${more}` : "";
      if (stuck)
        return `${id} was run, and could not be looked at within 4 seconds: one of its scripts runs on and on, or leaves the page.${amiss}`;
      const is = text.replace(/\s+/g, " ").trim();
      const shows = is ? `shows this text: ${is.length > each ? `${is.slice(0, each)}…` : is}` : "shows no text.";
      return `${id} was run.${amiss ? `${amiss}\nIt ${shows}` : ` No errors. It ${shows}`}`;
    })
    .join("\n\n");
}
