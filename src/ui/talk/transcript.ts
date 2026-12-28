// A conversation as Markdown: what the user said as quotes, the answers as they are. Steps, thoughts and side questions
// stay out.
import type { Item } from "./thread.ts";

export const transcript = (items: readonly Item[]): string =>
  items
    .flatMap((i) => (i.kind === "user" && !i.side ? [i.text.replace(/^/gm, "> ")] : i.kind === "text" ? [i.text.trim()] : []))
    .join("\n\n");
