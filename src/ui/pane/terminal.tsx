// A terminal in a tab. What draws it is loaded when the first one opens.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { runs, seekTaken } from "../state/view.ts";
import { runsIn } from "./tabs.ts";

/**
 * `id` names its shell, `shell` says which program that is. `seek`: it is to take the keyboard. It never does so by
 * itself: words that are typed for the agent would run here.
 */
export function Terminal({ id, shell, project, seek }: { id: string; shell: string; project: string; seek: boolean }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const said = useRef(t);
  said.current = t;
  /** How to give it the keyboard, once it is on screen. */
  const [take, setTake] = useState<{ focus: () => void } | null>(null);
  useEffect(() => {
    if (!seek || !take) return;
    take.focus();
    seekTaken();
  }, [seek, take]);
  useEffect(() => {
    const here = box.current!;
    let left = false;
    let leave = () => {};
    void import("./screen.ts").then(async ({ showScreen }) => {
      const words = {
        bye: () => said.current("已结束，按 Enter 重新打开"),
        titled: (title: string) => runs(id, runsIn(title, shell)),
      };
      const off = await showScreen(here, id, project, words, (focus) => setTake({ focus }));
      if (left) off();
      else leave = off;
    });
    return () => {
      left = true;
      leave();
    };
  }, [id, shell, project]);
  return <div ref={box} className="shell" />;
}
