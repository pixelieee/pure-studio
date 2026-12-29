// A part of a page on the board: which one lies at a place, what it is called, and the page with that part changed. Where no
// script of the page has run, what is seen is what its HTML says, and a part is found in both by the same way down.
import type { Point, Shape } from "../../shared/board.ts";
import { partText } from "../../shared/picked.ts";

export type Page = Extract<Shape, { kind: "page" }>;

/** `path`: down from the outermost element, which child it is each time. `html`: the page it was found in. */
export interface Part {
  page: string;
  html: string;
  path: readonly number[];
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
  return path.length > 1 ? { page: page.id, html: page.html, path } : null;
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

/** Whether this element of the page as it looks after it has run is the one that its HTML has there. */
export function isWritten({ html, path }: Part, e: Element): boolean {
  const was = elementOf(new DOMParser().parseFromString(html, "text/html"), path);
  return !!was && was.localName === e.localName && was.className === e.className && was.textContent === e.textContent;
}

const named = (e: Element): string => [e.localName, ...e.classList].slice(0, 3).join(".");

/** What can be read in it, in one line. */
// biome-ignore lint/performance/useDomNodeTextContent: the words of two lines are not one word
export const spoken = (e: Element): string => (e as HTMLElement).innerText?.replace(/\s+/g, " ").trim() ?? "";

/** The part as a quote in a message. */
export function quoteOf(page: Page, e: Element): string {
  const words = spoken(e);
  const way: string[] = [];
  for (let at: Element | null = e; at && at.localName !== "body" && way.length < 4; at = at.parentElement) way.unshift(named(at));
  return partText(`${page.text || page.id} · ${words ? words.slice(0, 40) : `<${e.localName}>`}`, [
    ["page", page.id],
    ["element", way.join(" > ")],
    ["html", e.outerHTML.slice(0, 600)],
  ]);
}
