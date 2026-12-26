// Messages sent while a task runs. The agent answers them at once, beside the task, and then gives them to the task.
// Until the task takes one in it stands at the end of the conversation; then it is part of it, with its answer.
import type { Item, Thread } from "./thread.ts";

export interface Aside {
  id: number;
  text: string;
  /** The answer; null while it is on its way. */
  reply: string | null;
  /** The task stopped without it. */
  missed?: true;
  /** A side question: the task never gets it, and the agent will not know of it. */
  side?: true;
}

const NOTICE = /^<notice[ >][\s\S]*<\/notice>\s*$/;

/** The user's words in a message, without the notes pure adds for the model; null when it holds nothing else. */
export function wordsOf(content: string | { type: string; text?: string }[]): string | null {
  if (typeof content === "string") return NOTICE.test(content) ? null : content;
  // Only the first text is the user's; what follows it is a note too (in plan mode).
  const own = content.filter((b) => !(b.type === "text" && NOTICE.test(b.text ?? "")));
  return own.length || !content.length ? (own.find((b) => b.type === "text")?.text ?? "") : null;
}

export const asked = (t: Thread, id: number, text: string, side?: true): Thread => ({
  ...t,
  asides: [...t.asides, { id, text, reply: null, ...(side && { side }) }],
});

type Said = Extract<Item, { kind: "user" }>;
const change = (t: Thread, id: number, reply: string | undefined): Thread => ({
  ...t,
  asides: t.asides.flatMap((a) => (a.id !== id ? [a] : reply === undefined ? [] : [{ ...a, reply }])),
  items: t.items.some((i) => i.kind === "user" && i.aside === id)
    ? t.items.map((i) => (i.kind === "user" && i.aside === id ? { ...i, reply } : i))
    : t.items,
});

/** The answer is there. The task may have taken the message in already. */
export function replied(t: Thread, id: number, reply: string): Thread {
  const now = change(t, id, reply || undefined);
  return t.running ? now : putDown(now);
}

/** There will be no answer: the message is an ordinary one again. */
export const unanswered = (t: Thread, id: number): Thread => change(t, id, undefined);

/**
 * The task stopped before it took the message in, whatever the answer promises: it stays, marked as not done. The
 * answer may be here before the last lines of the task, or after a new one began; the message goes below either.
 */
export function leftOver(t: Thread, id: number, reply: string): Thread {
  if (!t.asides.some((a) => a.id === id)) return replied(t, id, reply);
  const marked = { ...t, asides: t.asides.map((a) => (a.id === id ? { ...a, reply, missed: true as const } : a)) };
  return t.running ? marked : putDown(marked);
}

/** Nothing runs any more: messages that were not taken in, and side questions with their answers, get their place in the conversation. */
export function putDown(t: Thread): Thread {
  const over = (a: Aside) => a.missed || (a.side && a.reply !== null);
  const done = t.asides.filter(over);
  if (!done.length) return t;
  const said = done.map(
    (a, i): Item => ({
      kind: "user",
      id: t.next + i,
      text: a.text,
      aside: a.id,
      reply: a.reply || undefined,
      ...(a.side ? { side: true } : { missed: true }),
    }),
  );
  return { ...t, asides: t.asides.filter((a) => !over(a)), items: [...t.items, ...said], next: t.next + said.length };
}

/** The task takes in a message: what stays with it, and the thread without it at the end. */
export function takenIn(t: Thread, text: string): [Thread, Pick<Said, "aside" | "reply">] {
  const aside = t.asides.find((a) => a.text === text && !a.missed && !a.side);
  if (!aside) return [t, {}];
  return [
    { ...t, asides: t.asides.filter((a) => a !== aside) },
    { aside: aside.id, reply: aside.reply },
  ];
}
