// The colours of a whole file. It stays one text however long it is, so that it opens at once and can be selected: the
// browser colours places of that text (the CSS custom highlights in css/talk/code.css), and only those near what one sees.
import { type RefObject, useLayoutEffect } from "react";
import { useLexing } from "./code.tsx";
import type { Lexer } from "./lexer.ts";

/** How long the window may be kept from anything else, in ms. */
const SLICE = 6;
/** The most places coloured at a time: a file may be one line. */
const MOST = 10_000;

/** Where each line of a text begins. */
function linesIn(text: string): number[] {
  const out = [0];
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) out.push(i + 1);
  return out;
}

/** The index in `found` of the first place that ends after `at`. */
function firstAfter(found: readonly number[], at: number): number {
  let [from, to] = [0, found.length / 3];
  while (from < to) {
    const mid = (from + to) >> 1;
    if (found[mid * 3 + 1]! > at) to = mid;
    else from = mid + 1;
  }
  return from * 3;
}

/** Colours the text of `pre`, which scrolls in `box`, until the returned function is called. */
function paint(box: HTMLElement, pre: HTMLElement, text: string, lexer: Lexer, kinds: readonly string[]): () => void {
  const starts = linesIn(text);
  const highlights = kinds.map((kind) => {
    const h = new Highlight();
    CSS.highlights.set(`c-${kind}`, h);
    return h;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let done = { from: 0, to: -1 }; // the lines that have their colours
  const draw = () => {
    clearTimeout(timer);
    const node = pre.firstChild;
    if (!node) return;
    const height = Number.parseFloat(getComputedStyle(pre).lineHeight);
    const top = (box.getBoundingClientRect().top - pre.getBoundingClientRect().top) / height;
    const seen = Math.ceil(box.clientHeight / height);
    const line = (n: number) => Math.min(starts.length - 1, Math.max(0, Math.floor(n)));
    if (line(top) >= done.from && line(top + seen) <= done.to) return;
    // A screen more on either side, so that most scrolling finds its colours there.
    const now = { from: line(top - seen), to: line(top + 2 * seen) };
    const [from, to] = [starts[now.from]!, starts[now.to + 1] ?? text.length];
    if (!lexer.read(to, SLICE)) {
      timer = setTimeout(draw);
      return;
    }
    done = now;
    for (const h of highlights) h.clear();
    const { found } = lexer;
    for (let i = firstAfter(found, from), n = 0; i < found.length && found[i]! < to && n < MOST; i += 3, n++)
      highlights[found[i + 2]!]!.add(
        new StaticRange({ startContainer: node, startOffset: found[i]!, endContainer: node, endOffset: found[i + 1]! }),
      );
  };
  const later = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  draw();
  box.addEventListener("scroll", later, { passive: true });
  const size = new ResizeObserver(later);
  size.observe(box);
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    box.removeEventListener("scroll", later);
    size.disconnect();
    for (const kind of kinds) CSS.highlights.delete(`c-${kind}`);
  };
}

/** Colour a file that is shown as one text: `pre` holds it, `box` scrolls. The colours are those of one file at a time: `on` is the one in sight. */
export function useSource(
  box: RefObject<HTMLElement | null>,
  pre: RefObject<HTMLElement | null>,
  text: string,
  path: string,
  on: boolean,
): void {
  const lexing = useLexing(true);
  useLayoutEffect(() => {
    const language = lexing?.languageOf(path);
    if (!on || !lexing || !language || !box.current || !pre.current) return;
    return paint(box.current, pre.current, text, new lexing.Lexer(text, language), lexing.KINDS);
  }, [lexing, box, pre, text, path, on]);
}
