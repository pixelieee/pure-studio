// Messages sent while a task runs. The agent answers them at once, beside the task, and then gives them to the task.
// Until the task takes one in it stands at the end of the conversation; then it is part of it, with its answer.
import type { Item, Thread } from "./thread.ts";

export interface Aside {
  id: number;
  text: string;
  /** The answer; null while it is on its way. */
  reply: string | null;
}

const NOTICE = /^<notice[ >][\s\S]*<\/notice>\s*$/;

/** The user's words in a message, without the notes pure adds for the model; null when it holds nothing else. */
export function wordsOf(content: string | { type: string; text?: string }[]): string | null {
  if (typeof content === "string") return NOTICE.test(content) ? null : content;
  // Only the first text is the user's; what follows it is a note too (in plan mode).
  const own = content.filter((b) => !(b.type === "text" && NOTICE.test(b.text ?? "")));
  return own.length || !content.length ? (own.find((b) => b.type === "text")?.text ?? "") : null;
}

export const asked = (t: Thread, id: number, text: string): Thread => ({ ...t, asides: [...t.asides, { id, text, reply: null }] });

type Said = Extract<Item, { kind: "user" }>;
const change = (t: Thread, id: number, reply: string | undefined): Thread => ({
  ...t,
  asides: t.asides.flatMap((a) => (a.id !== id ? [a] : reply === undefined ? [] : [{ ...a, reply }])),
  items: t.items.some((i) => i.kind === "user" && i.aside === id)
    ? t.items.map((i) => (i.kind === "user" && i.aside === id ? { ...i, reply } : i))
    : t.items,
});

/** The answer is there. The task may have taken the message in already. */
export const replied = (t: Thread, id: number, reply: string): Thread => change(t, id, reply || undefined);

/** There will be no answer: the message is an ordinary one again. */
export const unanswered = (t: Thread, id: number): Thread => change(t, id, undefined);

/**
 * The task stopped before it took the message in, whatever the answer promises: the message stays where it is, marked
 * as not done, and what comes next stands below it.
 */
export function leftOver(t: Thread, id: number, reply: string): Thread {
  const aside = t.asides.find((a) => a.id === id);
  if (!aside) return replied(t, id, reply);
  const said: Item = { kind: "user", id: t.next, text: aside.text, aside: id, reply: reply || undefined, missed: true };
  return { ...t, asides: t.asides.filter((a) => a !== aside), items: [...t.items, said], next: t.next + 1 };
}

/** The task takes in a message: what stays with it, and the thread without it at the end. */
export function takenIn(t: Thread, text: string): [Thread, Pick<Said, "aside" | "reply">] {
  const aside = t.asides.find((a) => a.text === text);
  if (!aside) return [t, {}];
  return [
    { ...t, asides: t.asides.filter((a) => a !== aside) },
    { aside: aside.id, reply: aside.reply },
  ];
}
