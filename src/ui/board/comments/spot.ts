// The place of a comment: how it is told of when it is made, and where it is now, as its page may have changed since.
import { type Board, type Point, roomOf, type Shape } from "../../../shared/board.ts";
import type { Spot } from "../../../shared/comments.ts";
import { elementOf, type Page, type Part } from "../pick.ts";
import { measure } from "../shapes.tsx";

/** Words that are kept of an element, for finding it again. */
const WORDS = 200;

/** What an element is, in one word. The class of a drawing is no text, its attribute is. */
const kindOf = (e: Element): string => [e.localName, e.id && `#${e.id}`, e.getAttribute("class")?.trim()].filter(Boolean).join(" ");
const wordsOf = (e: Element): string => (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, WORDS);

/** Where a part of a page was clicked on. */
export function spotOfPart(part: Part, e: Element): Spot {
  const r = e.getBoundingClientRect();
  const { x, y } = part.at ?? { x: r.right, y: r.top };
  return { shape: part.page, x, y, path: part.path, as: kindOf(e), words: wordsOf(e), dx: x - r.x, dy: y - r.y };
}

/** A place on a shape, or its upper right corner; without a shape a place on the board. */
export function spotOn(board: Board, s: Shape | undefined, p?: Point): Spot {
  const room = s && roomOf(board, s, measure);
  if (!room) return p ?? { x: 0, y: 0 };
  return { shape: s.id, x: p ? p.x - room.x : room.w, y: p ? p.y - room.y : 0 };
}

/** The element that a comment is about, in its page as it is drawn now. */
export function elementAt({ path = [], as = "", words = "" }: Spot, drawn: Document): Element | null {
  const there = elementOf(drawn, path);
  const same = (e: Element) => kindOf(e) === as && wordsOf(e) === words;
  if (there && same(there)) return there;
  // Something may have come before it, or it was put elsewhere.
  const [tag = ""] = as.split(" ");
  for (const e of drawn.getElementsByTagName(tag)) if (same(e)) return e;
  // Its words were changed, or its class, as by what was asked for there.
  return there && (kindOf(there) === as || (there.localName === tag && wordsOf(there) === words)) ? there : null;
}

export interface Found {
  /** On the board. */
  at: Point;
  shape: Shape | undefined;
  e: Element | null;
  /** The element that it is about is not seen in the page now: this is where it was. */
  lost: boolean;
}

/** Where it is now; null once its shape is gone. `drawn`: a page as it is seen, or null while that is not known. */
export function foundAt(spot: Spot, board: Board, drawn: (page: Page) => Document | null): Found | null {
  const shape = spot.shape === undefined ? undefined : board.find((s) => s.id === spot.shape);
  if (!shape) return spot.shape === undefined ? { at: spot, shape, e: null, lost: false } : null;
  const room = roomOf(board, shape, measure);
  if (!room) return null;
  const was = { x: room.x + spot.x, y: room.y + spot.y };
  const page = spot.path && shape.kind === "page" ? drawn(shape) : null;
  if (!page) return { at: was, shape, e: null, lost: false };
  const e = elementAt(spot, page);
  const r = e?.getBoundingClientRect();
  if (!r || (!r.width && !r.height)) return { at: was, shape, e: null, lost: true };
  // In it, also where it has become smaller.
  const { dx = r.width, dy = 0 } = spot;
  return { at: { x: room.x + r.x + Math.min(dx, r.width), y: room.y + r.y + Math.min(dy, r.height) }, shape, e, lost: false };
}
