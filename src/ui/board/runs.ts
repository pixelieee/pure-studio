// The pages that run right on the board, and what they ask for: a link in one leads to another page.
import { type RefObject, useEffect, useRef, useState } from "react";
import type { Board } from "../../shared/board.ts";
import { show } from "../state/board.ts";
import { PAGE } from "./shapes.tsx";

/** `runs`: of each page that runs, which start it is. */
export function useRuns(
  task: string,
  board: Board,
  box: RefObject<HTMLElement | null>,
): { runs: Readonly<Record<string, number>>; run: (id: string) => void; stop: (id: string) => void } {
  const [runs, setRuns] = useState<Readonly<Record<string, number>>>({});
  const starts = useRef(0);
  const run = (id: string) => {
    const start = ++starts.current;
    setRuns((all) => ({ ...all, [id]: start }));
  };
  const stop = (id: string) => setRuns(({ [id]: _, ...rest }) => rest);
  const now = useRef({ board, runs, run, stop });
  now.current = { board, runs, run, stop };
  useEffect(() => {
    // What a page says may be anything.
    const hear = (e: MessageEvent<unknown>) => {
      if (typeof e.data !== "object" || !e.data) return;
      const frames = box.current?.querySelectorAll<HTMLIFrameElement>("iframe.works") ?? [];
      const from = [...frames]
        .find((f) => f.contentWindow === e.source)
        ?.closest("foreignObject")
        ?.id.slice(PAGE.length);
      if (from === undefined) return;
      const { board, runs, run, stop } = now.current;
      if ("page" in e.data) {
        const { page } = e.data;
        const to = board.find((s) => s.kind === "page" && s.id === page);
        if (!to) return;
        // One that runs goes on as it is.
        if (!runs[to.id]) run(to.id);
        show(task, [to.id]);
      } else if ("back" in e.data) {
        stop(from);
        box.current?.focus();
      }
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [task, box]);
  return { runs, run, stop };
}
