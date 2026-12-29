// The pages that run right on the board, and what they ask for: a link in one leads to another page, the wheel moves the board.
import { type RefObject, useEffect, useRef, useState } from "react";
import { type Board, isStill } from "../../shared/board.ts";
import { show } from "../state/board.ts";
import { PAGE } from "./shapes.tsx";

/** `alone`: the page that is looked at by itself, or "". It runs for so long, if there is something in it to run; `look`
 *  turns to another one, or to none. The answer: `runs` tells of each page that runs which start it is. */
export function useRuns(
  task: string,
  board: Board,
  box: RefObject<HTMLElement | null>,
  alone: string,
  look: (id: string) => void,
): { runs: Readonly<Record<string, number>>; run: (id: string) => void; stop: (id: string) => void } {
  const [runs, setRuns] = useState<Readonly<Record<string, number>>>({});
  const starts = useRef(0);
  const run = (id: string) => {
    const start = ++starts.current;
    setRuns((all) => ({ ...all, [id]: start }));
  };
  const stop = (id: string) => setRuns(({ [id]: _, ...rest }) => rest);
  const now = useRef({ board, runs, run, stop, alone, look });
  now.current = { board, runs, run, stop, alone, look };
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
      const { board, runs, run, stop, alone, look } = now.current;
      if ("page" in e.data) {
        const { page } = e.data;
        const to = board.find((s) => s.kind === "page" && s.id === page);
        if (!to) return;
        if (alone) return look(to.id);
        // One that runs goes on as it is.
        if (!runs[to.id]) run(to.id);
        show(task, [to.id]);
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
        if (alone) return look("");
        stop(from);
        box.current?.focus();
      }
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [task, box]);
  return { runs, run, stop };
}
