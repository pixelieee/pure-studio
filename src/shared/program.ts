// Pages that are one program: one of them holds it whole, the others show the same one begun at another screen. So each can be
// used to the end where it is, and there is one text to write and to change.
import type { Board, Shape } from "./board.ts";

type Page = Extract<Shape, { kind: "page" }>;

/** The program begun at this screen. Its script finds the name at the root: `document.documentElement.dataset.start`. */
export function begunAt(html: string, start: string): string {
  const said = `data-start="${start.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`;
  const root = /<html\b[^>]*>/i;
  if (root.test(html))
    return html.replace(root, (tag) => tag.replace(/\sdata-start="[^"]*"/i, "").replace(/^<html/i, (is) => `${is} ${said}`));
  return html.replace(/^\s*(<!doctype[^>]*>)?/i, (is) => `${is}<html ${said}>`);
}

/** The page that holds the program of this one: itself, or the one it shows. Undefined when that is gone. */
export function holderOf(board: Board, page: Page): Page | undefined {
  if (page.of === undefined) return page;
  const holder = board.find((s) => s.id === page.of);
  return holder?.kind === "page" && holder.of === undefined ? holder : undefined;
}

/** After a change of the board: what shows a program follows it, and keeps it as its own when the page that held it is gone. */
export function followed(board: Board): Board {
  if (!board.some((s) => s.kind === "page" && s.of !== undefined)) return board;
  let news = false;
  const next = board.map((s) => {
    if (s.kind !== "page" || s.of === undefined) return s;
    const holder = holderOf(board, s);
    if (!holder) {
      news = true;
      return own(s, s.html);
    }
    const html = begunAt(holder.html, s.start ?? "");
    if (html === s.html && holder.tweaks === s.tweaks) return s;
    news = true;
    const { tweaks: _, ...rest } = s;
    return { ...rest, html, ...(holder.tweaks && { tweaks: holder.tweaks }) };
  });
  return news ? next : board;
}

/** The pages that lead to one with another program, by a link or a script. What is done in one does not show in the other. */
export function apart(board: Board): string[] {
  const pages = board.filter((s) => s.kind === "page");
  const program = (p: Page) => holderOf(board, p)?.id ?? p.id;
  return pages.flatMap((p) => {
    if (p.of !== undefined) return [];
    const named = new Set([...p.html.matchAll(/["'`]#([\w-]{1,40})["'`]|href\s*=\s*#([\w-]{1,40})/g)].map((m) => m[1] ?? m[2]));
    // A place in the page itself goes by the same sign.
    const leads = pages.some((o) => named.has(o.id) && program(o) !== p.id && !new RegExp(`\\bid\\s*=\\s*["']?${o.id}\\b`).test(p.html));
    return leads ? [p.id] : [];
  });
}

/** The pages whose script calls up a box of the browser. A frame of ours shows none: the call returns at once, and nothing happens. */
export const boxed = (board: Board): string[] =>
  board.flatMap((s) => {
    if (s.kind !== "page" || s.of !== undefined) return [];
    const calls = [...s.html.matchAll(/(?<![\w$.-]|function\s)(?:window\.)?(alert|confirm|prompt)\s*\(/g)].map((m) => m[1]!);
    // One that the page has made itself is no box of the browser.
    return calls.some((name) => !new RegExp(`function\\s+${name}\\b|\\b${name}\\s*=[^=]`).test(s.html)) ? [s.id] : [];
  });

/** The pages with a program of which the board shows one screen only, whether it has others or not. */
export const single = (board: Board): string[] =>
  board.flatMap((s) =>
    s.kind === "page" && /<script\b/i.test(s.html) && !board.some((o) => o.kind === "page" && (o.id === s.id ? o.of : o.of === s.id))
      ? [s.id]
      : [],
  );

/** A page with HTML of its own, which follows no other. */
export function own({ of: _, start: __, ...page }: Page, html: string): Page {
  return { ...page, html };
}
