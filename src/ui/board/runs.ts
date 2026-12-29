// The pages that run right on the board, and what they ask for: a link in one shows the other page
// in the same place, the wheel moves the board.
import { type RefObject, useEffect, useRef, useState } from "react";
import { type Board, isStill } from "../../shared/board.ts";
import { PAGE } from "./shapes.tsx";

/** Where a page that runs has led to. `been`: the pages that were shown in its place, itself not among them. All of them go on, so
 *  that each is as it was left. `way`: those that led to one another, the last one is there now; with none it is the page itself. */
export interface Trail {
  been: readonly string[];
  way: readonly string[];
}

/** What a page of the board is called, "" for none. */
export function nameOf(board: Board, id: string | undefined): string {
  const page = board.find((s) => s.id === id);
  return page?.kind === "page" ? page.text || page.id : "";
}

/** `alone`: the page that is looked at by itself, or "". It runs for so long, if there is something in it to run; `leave` ends that. The answer: `runs` tells of each page that runs which start it is. */
export function useRuns(
  board: Board,
  box: RefObject<HTMLElement | null>,
  alone: string,
  leave: () => void,
): {
  runs: Readonly<Record<string, number>>;
  trails: Readonly<Record<string, Trail>>;
  run: (id: string) => void;
  /** Shows the one before again, where it has led to another; `all`: the page itself. */
  leadBack: (id: string, all?: boolean) => void;
  stop: (id: string) => void;
} {
  const [runs, setRuns] = useState<Readonly<Record<string, number>>>({});
  const [trails, setTrails] = useState<Readonly<Record<string, Trail>>>({});
  const starts = useRef(0);
  const home = (id: string) => setTrails(({ [id]: _, ...rest }) => rest);
  const run = (id: string) => {
    const start = ++starts.current;
    setRuns((all) => ({ ...all, [id]: start }));
    home(id);
  };
  const stop = (id: string) => {
    setRuns(({ [id]: _, ...rest }) => rest);
    home(id);
  };
  const leadBack = (id: string, whole = false) =>
    setTrails((all) => (all[id] ? { ...all, [id]: { ...all[id], way: whole ? [] : all[id].way.slice(0, -1) } } : all));
  const now = useRef({ board, runs, trails, run, leadBack, stop, alone, leave });
  now.current = { board, runs, trails, run, leadBack, stop, alone, leave };
  const works = board.some((s) => s.id === alone && s.kind === "page" && !isStill(s.html));
  useEffect(() => {
    const { runs, run } = now.current;
    // One that ran on the board already goes on as it is, also afterwards.
    if (!works || runs[alone]) return;
    run(alone);
    return () => now.current.stop(alone);
  }, [works, alone]);
  useEffect(() => {
    // What a page says may be anything.
    const hear = (e: MessageEvent<unknown>) => {
      if (typeof e.data !== "object" || !e.data) return;
      const frames = box.current?.querySelectorAll<HTMLIFrameElement>("iframe.works") ?? [];
      const frame = [...frames].find((f) => f.contentWindow === e.source);
      const from = frame?.closest("foreignObject")?.id.slice(PAGE.length);
      if (!frame || from === undefined) return;
      const { board, trails, leadBack, stop, alone, leave } = now.current;
      if ("page" in e.data) {
        const { page } = e.data;
        const to = board.find((s) => s.kind === "page" && s.id === page);
        if (!to) return;
        setTrails((all) => {
          const { been, way } = all[from] ?? { been: [], way: [] };
          if (to.id === from) return { ...all, [from]: { been, way: [] } };
          // One that is on the way already is gone back to.
          const at = way.indexOf(to.id);
          return {
            ...all,
            [from]: { been: been.includes(to.id) ? been : [...been, to.id], way: at < 0 ? [...way, to.id] : way.slice(0, at + 1) },
          };
        });
      } else if ("wheel" in e.data) {
        const w = e.data.wheel as Partial<Record<"deltaX" | "deltaY" | "clientX" | "clientY" | "ctrlKey" | "shiftKey", unknown>> | null;
        const [deltaX, deltaY, x, y] = [w?.deltaX, w?.deltaY, w?.clientX, w?.clientY].map(Number) as [number, number, number, number];
        if (![deltaX, deltaY, x, y].every(Number.isFinite)) return;
        const at = frame.getBoundingClientRect();
        const scale = at.width / frame.offsetWidth;
        const place = { clientX: at.x + x * scale, clientY: at.y + y * scale };
        box.current?.dispatchEvent(
          new WheelEvent("wheel", { deltaX, deltaY, ...place, ctrlKey: !!w?.ctrlKey, shiftKey: !!w?.shiftKey, cancelable: true }),
        );
      } else if ("back" in e.data) {
        if (trails[from]?.way.length) return leadBack(from);
        if (alone) return leave();
        stop(from);
        box.current?.focus();
      }
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [box]);
  return { runs, trails, run, leadBack, stop };
}
