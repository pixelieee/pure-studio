// How a page of the board looks that draws itself with scripts. At rest no script of it runs, so it would be blank: it is run
// once, out of sight and apart from everything (main/board/run-page.ts), and what it shows then is kept as a page without scripts.
import { useEffect, useRef, useState } from "react";
import type { Shape } from "../../shared/board.ts";
import { isRead, stampOf, useStamp, withData } from "./data/data.ts";

type Page = Pick<Extract<Shape, { kind: "page" }>, "html" | "w" | "h">;

/** A page says no more than this, in characters, about how it looks. */
export const MOST = 4_000_000;
/** After it has loaded, before it is asked; it answers once it has come to rest (main/board/run-page.ts). And how long it may take altogether. */
const SETTLES_MS = 50;
const PATIENCE_MS = 4000;
/** The looks that are kept: a board has fewer pages. */
const KEPT = 60;

const looks = new Map<string, { look: Promise<string>; is?: string }>();
/** One page after the other: each has a process of its own meanwhile. */
let turn: Promise<unknown> = Promise.resolve();

const drawsItself = (html: string): boolean => /<script\b|\sonload\s*=/i.test(html);
/** With other data it looks another way. */
const keyOf = ({ html, w, h }: Page): string => `${w} ${h} ${stampOf(html)} ${html}`;

/** Run it, and ask it how it looks. Its own HTML when it does not say. */
async function run({ html, w, h }: Page): Promise<string> {
  const address = await withData(html)
    .then((all) => window.studio.runPage(all, true))
    .catch(() => "");
  if (!address) return html;
  const place = document.createElement("div");
  place.className = "first-look";
  place.inert = true;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts allow-forms");
  [frame.width, frame.height] = [String(w), String(h)];
  frame.src = address;
  place.append(frame);
  let resolve: (look: string) => void = () => {};
  const promise = new Promise<string>((r) => {
    resolve = r;
  });
  // What it says may be anything: it is shown as any page at rest is.
  const hear = (e: MessageEvent<unknown>) => {
    if (e.source !== frame.contentWindow || typeof e.data !== "object" || !e.data || !("now" in e.data)) return;
    if (typeof e.data.now === "string" && e.data.now.length <= MOST) resolve(e.data.now);
  };
  // What loads first only waits for the size of the frame (main/board/run-page.ts).
  let loads = 0;
  frame.onload = () => ++loads === 2 && setTimeout(() => frame.contentWindow?.postMessage({ hold: "at rest" }, "*"), SETTLES_MS);
  addEventListener("message", hear);
  const over = setTimeout(() => resolve(html), PATIENCE_MS);
  document.body.append(place);
  try {
    return await promise;
  } finally {
    clearTimeout(over);
    removeEventListener("message", hear);
    place.remove();
  }
}

/** Its HTML as it looks once its scripts have run; the same HTML for one without any. */
export function firstLook(page: Page): Promise<string> {
  if (!drawsItself(page.html)) return Promise.resolve(page.html);
  // Its key says which data it has, so that has to be read.
  if (!isRead(page.html)) return withData(page.html).then(() => firstLook(page));
  const key = keyOf(page);
  const known = looks.get(key);
  if (known) return known.look;
  const look = turn.then(() => run(page));
  turn = look;
  const entry: { look: Promise<string>; is?: string } = { look };
  void look.then((is) => {
    entry.is = is;
  });
  looks.set(key, entry);
  if (looks.size > KEPT) looks.delete(looks.keys().next().value!);
  return look;
}

/** What a page looks like that was changed right where it is drawn, by the document that shows it. */
const shows = new WeakMap<Document, string>();

/** A page whose styles were changed in `drawn` too: it looks like that now, and neither runs for it nor is drawn anew. `was`: its HTML
 *  before. As long as it is not known what that looks like, `drawn` lacks what its scripts make, and the page runs as any other. */
export function looksLike(page: Page, was: string, drawn: Document): void {
  if (drawsItself(was) && looks.get(keyOf({ ...page, html: was }))?.is === undefined) return;
  const look = drawsItself(page.html) ? `${drawn.doctype ? "<!doctype html>\n" : ""}${drawn.documentElement.outerHTML}` : page.html;
  if (look !== page.html) looks.set(keyOf(page), { look: Promise.resolve(look), is: look });
  shows.set(drawn, look);
}

/** Whether this document shows that look, though it was loaded as another one. */
export const isShown = (drawn: Document | null, look: string): boolean => !!drawn && shows.get(drawn) === look;

/** The same for what is on screen: until it is known, its HTML as it is. */
export function useFirstLook(page: Page): string {
  const [, setKnown] = useState("");
  const { html, w, h } = page;
  const stamp = useStamp(html);
  /** With the data before: it stays until the page has been drawn with the new one. */
  const before = useRef({ html: "", look: "" });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `stamp` is another one for other data
  useEffect(() => {
    let on = true;
    void firstLook({ html, w, h }).then((look) => on && look !== html && setKnown(keyOf({ html, w, h })));
    return () => {
      on = false;
    };
  }, [html, w, h, stamp]);
  const look = looks.get(keyOf(page))?.is;
  if (look !== undefined) before.current = { html, look };
  return look ?? (before.current.html === html ? before.current.look : html);
}
