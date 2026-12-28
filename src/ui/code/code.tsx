// Code in colour. It is there as plain text at once; the colours come when it is near the part one sees, and the part
// of the app that knows languages is loaded with the first of it. Text stays text: a piece is an element, never HTML.
import { memo, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import type { Row } from "../review/diff.ts";
import type { Block, Piece } from "./lexer.ts";

type Lexing = typeof import("./lexer.ts");

/** Code longer than this stays plain where every piece is an element. The file view has no such end: see source.ts. */
const LONG = 50_000;

let lexing: Lexing | undefined;
let loading: Promise<void> | undefined;
/** The part that reads code. Without it, should it not load, code is plain. */
const load = (): Promise<void> => {
  loading ??= import("./lexer.ts").then(
    (part) => {
      lexing = part;
    },
    () => {},
  );
  return loading;
};
/** The same, once there is something `wanted` for. */
export function useLexing(wanted: boolean): Lexing | undefined {
  const [, setReady] = useState(!!lexing);
  useEffect(() => {
    if (!wanted || lexing) return;
    let current = true;
    void load().then(() => current && setReady(true));
    return () => {
      current = false;
    };
  }, [wanted]);
  return wanted ? lexing : undefined;
}

/** What waits to be seen, and what to do then: one observer for all of it. */
const waiting = new WeakMap<Element, () => void>();
const watch = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) waiting.get(target)?.();
  },
  // Before one gets there, inside whatever scrolls.
  { scrollMargin: "600px" } as IntersectionObserverInit,
);
/** Whether an element has been near the part one sees; from then on it counts as near. */
function useNear(box: RefObject<Element | null>, wanted: boolean): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const e = box.current;
    if (!wanted || near || !e) return;
    waiting.set(e, () => setNear(true));
    watch.observe(e);
    return () => watch.unobserve(e);
  }, [box, wanted, near]);
  return near && wanted;
}

const Line = memo(function Line({ pieces }: { pieces: Piece[] }): ReactNode {
  return pieces.map(({ text, kind }, i) =>
    kind ? (
      <span key={i} className={`c-${kind}`}>
        {text}
      </span>
    ) : (
      text
    ),
  );
});

/** A block of code. `lang`: a language or a file name. While it is being written the lines before the last are drawn once. */
export function Code({ text, lang, className }: { text: string; lang: string; className?: string }): ReactNode {
  const box = useRef<HTMLPreElement>(null);
  const block = useRef<Block>(null);
  const near = useNear(box, !!lang && text.length <= LONG);
  const lexing = useLexing(near);
  if (lexing && !(block.current?.name === lang && block.current.grow(text))) block.current = new lexing.Block(text, lang);
  const lines = lexing && block.current?.lines;
  return (
    <pre ref={box} className={className}>
      {lines
        ? lines.map((pieces, i) => (
            <span key={i}>
              <Line pieces={pieces} />
              {i < lines.length - 1 && "\n"}
            </span>
          ))
        : text}
    </pre>
  );
}

/** The texts of the rows of a change, in the colours of its file. `box` goes on the element that holds the rows. */
export function useRows<E extends Element>(
  rows: readonly Row[],
  path: string,
): { box: RefObject<E | null>; textOf: (row: number, text: string) => ReactNode } {
  const box = useRef<E>(null);
  const short = useMemo(() => rows.reduce((n, r) => n + (r.kind === "gap" ? 0 : r.text.length), 0) <= LONG, [rows]);
  const lexing = useLexing(useNear(box, short));
  const lines = useMemo(() => lexing?.rowsOf(rows, path), [lexing, rows, path]);
  return { box, textOf: (row, text) => (lines ? <Line pieces={lines[row]!} /> : text) };
}
