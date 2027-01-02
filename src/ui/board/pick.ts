// A part of a page on the board: which one lies at a place, what it is called, and the page with that part changed. Where no
// script of the page has run, what is seen is what its HTML says, and a part is found in both by the same way down.
import type { Point, Shape } from "../../shared/board.ts";
import { inWindow, type View } from "./view.ts";

export type Page = Extract<Shape, { kind: "page" }>;

/** `path`: down from the outermost element, which child it is each time. `html`: the page it was found in. */
export interface Part {
  page: string;
  html: string;
  path: readonly number[];
  /** Where it was clicked on, in px of the page. */
  at?: Point;
}

export function elementOf(page: Document, path: readonly number[]): Element | null {
  let e: Element | undefined = page.documentElement;
  for (const n of path) e = e?.children[n];
  return e ?? null;
}

const pathOf = (e: Element): number[] => {
  const up = e.parentElement;
  return up ? [...pathOf(up), [...up.children].indexOf(e)] : [];
};

/** The part of a page at a place on the board; null where there is only its ground. */
export function partAt(page: Page, drawn: Document, p: Point): Part | null {
  const at = drawn.elementFromPoint(p.x - page.x, p.y - page.y);
  // A drawing is one thing.
  const e = at?.closest("svg") ?? at;
  const path = e ? pathOf(e) : [];
  return path.length > 1 ? { page: page.id, html: page.html, path, at: { x: p.x - page.x, y: p.y - page.y } } : null;
}

/** The same part in the page as it is now; null where something else has come to its place. What a script makes stands in neither. */
export function partStill(part: Part, html: string): Part | null {
  if (part.html === html) return part;
  const [was, is] = [part.html, html].map((h) => elementOf(new DOMParser().parseFromString(h, "text/html"), part.path));
  return like(was ?? null, is ?? null) ? { ...part, html } : null;
}

/** Whether a place on the board is in this part of the page. */
export function covers(part: Part, page: Page, drawn: Document | null | undefined, p: Point): boolean {
  const r = part.page === page.id && drawn ? elementOf(drawn, part.path)?.getBoundingClientRect() : undefined;
  const [x, y] = [p.x - page.x, p.y - page.y];
  return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

export interface Room {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where a part is, in px of the board's window. */
export function placeOf(page: Page, e: Element, v: View): Room {
  const r = e.getBoundingClientRect();
  const { x, y } = inWindow(v, { x: page.x + r.x, y: page.y + r.y });
  return { left: x, top: y, width: r.width * v.scale, height: r.height * v.scale };
}

/** What it lies in, or null if that is the page. */
export const outer = (part: Part): Part | null => (part.path.length > 2 ? { ...part, path: part.path.slice(0, -1) } : null);

/** Its words, where it has nothing but words. */
export const wordsOf = (e: Element): string | null => (e.childElementCount || !e.textContent?.trim() ? null : e.textContent);

/** The page as it is once `f` has changed this part of it. */
export function changedPart({ html, path }: Part, f: (e: Element) => void): string {
  const page = new DOMParser().parseFromString(html, "text/html");
  const e = elementOf(page, path);
  if (e) f(e);
  return `${page.doctype ? "<!doctype html>\n" : ""}${page.documentElement.outerHTML}`;
}

/** The class of a drawing is no text, its attribute is. */
const like = (a: Element | null, b: Element | null): boolean =>
  a?.localName === b?.localName && ["class", "id"].every((name) => a?.getAttribute(name) === b?.getAttribute(name));

/** What the HTML of the page has of an element that is seen, after the page has run: `all` of it as it is, its frame (`itself`), which a
 *  script has filled, or nothing of it. */
export function writtenOf({ html, path }: Part, e: Element): "all" | "itself" | "" {
  const was = elementOf(new DOMParser().parseFromString(html, "text/html"), path);
  if (!was || !like(was, e)) return "";
  return was.textContent === e.textContent ? "all" : e.childElementCount ? "itself" : "";
}

const named = (e: Element): string => [e.localName, ...e.classList].slice(0, 3).join(".");

/** What can be read in it, in one line. */
// biome-ignore lint/performance/useDomNodeTextContent: the words of two lines are not one word
export const spoken = (e: Element): string => (e as HTMLElement).innerText?.replace(/\s+/g, " ").trim() ?? "";

/** What the user reads of it. */
export const partName = (page: Page, e: Element): string => `${page.text || page.id} · ${spoken(e).slice(0, 40) || `<${e.localName}>`}`;

/** What the agent is told of it. */
export function aboutPart(page: Page, e: Element): [what: string, value: string][] {
  const way: string[] = [];
  for (let at: Element | null = e; at && at.localName !== "body" && way.length < 4; at = at.parentElement) way.unshift(named(at));
  return [
    ["page", page.id],
    ["element", way.join(" > ")],
    ["html", e.outerHTML.slice(0, 600)],
  ];
}
