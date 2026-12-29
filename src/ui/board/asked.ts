// Pages that were clicked on in the conversation: the board goes to them, and a frame around them says which they are.
import { type RefObject, useEffect, useRef, useState } from "react";
import { type Board, roomOf, roomOfAll } from "../../shared/board.ts";
import { glide, type Seen } from "./glide.ts";
import { measure } from "./shapes.tsx";
import { fitted, type View } from "./view.ts";

/** How long they are marked, in ms: as long as the frame shines (css/board.css). */
const LIT = 1600;
/** What was answered already: the board may be closed and opened again. */
const answered = new WeakSet<readonly string[]>();

/** `asked`: the ids; another array each time. `alone`: a page is looked at by itself. `look`: looks at that one instead, or
 *  at none. The answer: which are marked now, and the how manieth time that is. */
export function useAsked(
  p: Seen & {
    on: boolean;
    asked: readonly string[] | undefined;
    alone: boolean;
    look: (id: string) => void;
    board: Board;
    box: RefObject<HTMLElement | null>;
  },
): { ids: readonly string[]; time: number } {
  const { on, asked, box } = p;
  const now = useRef(p);
  now.current = p;
  const [lit, setLit] = useState<{ ids: readonly string[]; time: number }>({ ids: [], time: 0 });
  /** Where the board went last, and for which pages. */
  const went = useRef<{ ids: readonly string[]; to: View } | null>(null);
  const wayTo = (ids: readonly string[]): View | null => {
    const { clientWidth: w, clientHeight: h } = box.current!;
    const { board } = now.current;
    const room = roomOfAll(
      board.filter((s) => ids.includes(s.id) && roomOf(board, s, measure)),
      measure,
    );
    return w && room ? fitted(room, w, h) : null;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each time it is asked for
  useEffect(() => {
    if (!on || !asked || answered.has(asked)) return;
    answered.add(asked);
    setLit(({ time }) => ({ ids: asked, time: time + 1 }));
    // By itself one is seen whole already; several are not.
    if (now.current.alone) return now.current.look(asked.length === 1 ? asked[0]! : "");
    const to = wayTo(asked);
    if (!to) return;
    went.current = { ids: asked, to };
    return glide(() => now.current, to);
  }, [on, asked]);
  useEffect(() => {
    if (!lit.ids.length) return;
    const timer = setTimeout(() => setLit(({ time }) => ({ ids: [], time })), LIT);
    return () => clearTimeout(timer);
  }, [lit]);
  // The pane may still be opening: as long as nobody moved the board it goes on showing them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: it reads what is there then
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      const last = went.current;
      if (!last || now.current.view !== last.to) return;
      const to = wayTo(last.ids);
      if (!to) return;
      went.current = { ...last, to };
      now.current.setView(to);
    });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [box]);
  return lit;
}
