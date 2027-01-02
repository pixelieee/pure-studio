// What is done with a comment, on the board and in the message that it goes out with.
import type { Shape } from "../../../shared/board.ts";
import type { Comment, Spot } from "../../../shared/comments.ts";
import { commentText } from "../../../shared/picked.ts";
import { comment, commentsOf } from "../../state/comments.ts";
import { state, type Task } from "../../state/state.ts";
import { quote, unquoteComment } from "../../state/tasks/messages.ts";
import { aboutPart, type Page } from "../pick.ts";
import { pieceOf } from "../picture.ts";

/** What a comment is about: its shape, and the element where it is about one. `held`: the page has run, and is seen as it looks now. */
export interface About {
  named: string;
  shape: Shape | undefined;
  e: Element | null;
  held: boolean;
}

/** The agent calls it by this, and the user reads its number on the board. */
const nextId = (all: readonly Comment[]): string => `c${Math.max(0, ...all.map((c) => numberOf(c))) + 1}`;
export const numberOf = ({ id }: Pick<Comment, "id">): number => Number(id.slice(1)) || 0;

async function pictureOf({ shape, e, held }: About): Promise<string> {
  if (!e || shape?.kind !== "page") return "";
  const drawn = e.ownerDocument;
  // A picture of the page begins at its top.
  if (held && drawn.querySelector("[data-held-at]")) return "";
  const { x, y, width, height } = e.getBoundingClientRect();
  const seen: Page = held ? { ...shape, html: drawn.documentElement.outerHTML } : shape;
  return pieceOf(seen, { x, y, w: width, h: height }).catch(() => "");
}

/** It goes out with the next message, with what it is about. */
async function goAlong(id: string, words: string, about: About): Promise<void> {
  const { open } = state;
  const { shape, e, named } = about;
  const where = e && shape?.kind === "page" ? aboutPart(shape, e) : shape ? ([[shape.kind, shape.id]] as const) : [];
  const picture = await pictureOf(about);
  quote(open, { text: commentText(named, id, where), words, comment: id, ...(picture && { picture }) });
}

/** `goes`: to the agent, with the next message. Without that it stays on the board, for the user. */
export async function add(task: Task, at: Spot, about: About, text: string, goes: boolean): Promise<void> {
  const id = nextId(commentsOf(task));
  comment(task.id, { does: "add", comment: { id, at, named: about.named, said: [{ by: "user", text, time: Date.now() }] } });
  if (goes) await goAlong(id, text, about);
}

export async function reply(task: Task, id: string, about: About, text: string, goes: boolean): Promise<void> {
  comment(task.id, { does: "say", id, said: { by: "user", text, time: Date.now() } });
  if (goes) await goAlong(id, text, about);
}

/** What was left on the board goes out after all. */
export const sendAlong = (id: string, about: About, unsent: readonly { text: string }[]): Promise<void> =>
  goAlong(id, unsent.map((s) => s.text).join("\n\n"), about);

export function drop(task: Task, id: string): void {
  unquoteComment(state.open, id);
  comment(task.id, { does: "remove", id });
}
