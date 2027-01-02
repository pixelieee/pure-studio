// What the user has said about places on the board, each pinned to its place, and what the agent answered. It is talk and no drawing:
// no step back takes it away, and the agent hears only of what was sent to it. Pure.

/** `path`, `as`, `words`: an element in the HTML of a page, by the way down to it, by what it is and by what it said, so that it is found
 *  again when the page has changed, and `dx`, `dy`: how far from its corner. `x`, `y`: in px from the corner of the shape, or of the
 *  board without one. */
export interface Spot {
  shape?: string;
  x: number;
  y: number;
  path?: readonly number[];
  as?: string;
  words?: string;
  dx?: number;
  dy?: number;
}
/** `time`: in ms, as Date.now() gives it. `sent`: the agent has got it. */
export interface Said {
  by: "user" | "agent";
  text: string;
  time: number;
  sent?: true;
}
/** `done`: what it asks for is done, as the agent or the user says. `named`: what it is about, in words for the user. */
export interface Comment {
  id: string;
  at: Spot;
  named: string;
  said: readonly Said[];
  done?: true;
  /** The agent has answered, and the user has not looked at it since. */
  news?: true;
}

export type CommentDeed =
  | { does: "add"; comment: Comment }
  | { does: "say"; id: string; said: Said }
  | { does: "done"; id: string; done: boolean }
  /** The agent has these now: all that the user has said there. */
  | { does: "sent"; ids: readonly string[] }
  /** Other words for the last that the user has said there and not sent. */
  | { does: "reword"; id: string; text: string }
  /** The user has looked at the answers there. */
  | { does: "read"; id: string }
  | { does: "remove"; id: string };

const MOST = { comments: 500, said: 200, text: 5000, words: 200, path: 200, far: 1_000_000 };

/** The comments after this deed; the same ones if it changes nothing. */
export function after(all: readonly Comment[], deed: CommentDeed): readonly Comment[] {
  const at = (id: string, f: (c: Comment) => Comment) => all.map((c) => (c.id === id ? f(c) : c));
  switch (deed.does) {
    case "add":
      return all.length >= MOST.comments || all.some((c) => c.id === deed.comment.id) ? all : [...all, deed.comment];
    case "say":
      // Who says more about it is not done with it.
      return at(deed.id, ({ done, news, ...c }) => ({
        ...c,
        ...(deed.said.by === "agent" && { ...(done && { done }), news: true as const }),
        said: [...c.said, deed.said].slice(-MOST.said),
      }));
    case "done":
      return at(deed.id, ({ done: _, ...c }) => ({ ...c, ...(deed.done && { done: true as const }) }));
    case "sent":
      return all.map((c) =>
        deed.ids.includes(c.id) ? { ...c, said: c.said.map((s) => (s.by === "user" ? { ...s, sent: true as const } : s)) } : c,
      );
    case "reword":
      return at(deed.id, (c) => {
        const last = c.said.findLast((s) => s.by === "user");
        return last && !last.sent ? { ...c, said: c.said.map((s) => (s === last ? { ...s, text: deed.text } : s)) } : c;
      });
    case "read":
      return all.some((c) => c.id === deed.id && c.news) ? at(deed.id, ({ news: _, ...c }) => c) : all;
    case "remove":
      return all.filter((c) => c.id !== deed.id);
  }
}

/** What the user has said there that the agent has not got yet. */
export const unsentIn = (c: Comment): readonly Said[] => c.said.filter((s) => s.by === "user" && !s.sent);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,40}$/.test(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Math.abs(v) <= MOST.far;
const cut = (v: unknown, most: number): string => (typeof v === "string" ? v.slice(0, most) : "");

function saidFrom(v: unknown): Said | null {
  const text = isObject(v) ? cut(v.text, MOST.text) : "";
  if (!isObject(v) || !text.trim() || (v.by !== "user" && v.by !== "agent") || typeof v.time !== "number") return null;
  return { by: v.by, text, time: v.time, ...(v.sent === true && { sent: true }) };
}

function spotFrom(v: unknown): Spot | null {
  if (!isObject(v) || !isNumber(v.x) || !isNumber(v.y)) return null;
  const path = Array.isArray(v.path) && v.path.length <= MOST.path && v.path.every(Number.isInteger) ? (v.path as number[]) : undefined;
  return {
    ...{ x: v.x, y: v.y },
    ...(isId(v.shape) && { shape: v.shape }),
    ...(path && { path, as: cut(v.as, MOST.words), words: cut(v.words, MOST.words) }),
    ...(path && isNumber(v.dx) && isNumber(v.dy) && { dx: v.dx, dy: v.dy }),
  };
}

/** Those of a file, or one from the window: what is none is left out. */
export const commentsFrom = (v: unknown): readonly Comment[] =>
  (Array.isArray(v) ? v.slice(0, MOST.comments) : []).flatMap((c): Comment[] => {
    const at = isObject(c) ? spotFrom(c.at) : null;
    const said = isObject(c) && Array.isArray(c.said) ? c.said.slice(-MOST.said).flatMap((s) => saidFrom(s) ?? []) : [];
    if (!isObject(c) || !isId(c.id) || !at || !said.length) return [];
    return [
      {
        id: c.id,
        at,
        named: cut(c.named, MOST.words),
        said,
        ...(c.done === true && { done: true }),
        ...(c.news === true && { news: true }),
      },
    ];
  });

/** What the window asks for; what is no deed is left out. */
export const deedsFrom = (v: unknown): readonly CommentDeed[] => (Array.isArray(v) ? v.flatMap((d) => deedFrom(d) ?? []) : []);

function deedFrom(v: unknown): CommentDeed | null {
  if (!isObject(v)) return null;
  if (v.does === "add") {
    const [comment] = commentsFrom([v.comment]);
    return comment ? { does: "add", comment } : null;
  }
  if (v.does === "sent") return Array.isArray(v.ids) ? { does: "sent", ids: v.ids.filter(isId) } : null;
  if (!isId(v.id)) return null;
  const { id } = v;
  if (v.does === "say") {
    const said = saidFrom(v.said);
    return said && { does: "say", id, said };
  }
  if (v.does === "reword") return cut(v.text, MOST.text).trim() ? { does: "reword", id, text: cut(v.text, MOST.text) } : null;
  if (v.does === "done") return { does: "done", id, done: v.done === true };
  return v.does === "remove" || v.does === "read" ? { does: v.does, id } : null;
}

/** Those that the agent has and that are not done, in words for it. */
export function commentsTold(all: readonly Comment[]): string {
  const open = all.flatMap((c) => {
    const known = c.said.filter((s) => s.by === "agent" || s.sent);
    return c.done || !known.some((s) => s.by === "user") ? [] : [{ c, known }];
  });
  if (!open.length) return "";
  const lines = open.map(({ c, known }) => {
    const where = c.at.shape ? ` on ${c.at.shape}` : ` at ${Math.round(c.at.x)}, ${Math.round(c.at.y)}`;
    return `${c.id}${where}, ${JSON.stringify(c.named)}: ${known.map((s) => `${s.by === "user" ? "user" : "you"}: ${JSON.stringify(s.text)}`).join("; ")}`;
  });
  return `Comments of the user that are open:\n${lines.join("\n")}`;
}
