// A terminal in a tab. What draws it is loaded when the first one opens.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "../context.ts";
import { runs } from "../state/view.ts";
import { runsIn } from "./tabs.ts";

/** `id` names its shell, `shell` says which program that is. */
export function Terminal({ id, shell, project }: { id: string; shell: string; project: string }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const said = useRef(t);
  said.current = t;
  useEffect(() => {
    const here = box.current!;
    let left = false;
    let leave = () => {};
    void import("./screen.ts").then(async ({ showScreen }) => {
      const off = await showScreen(here, id, project, {
        bye: () => said.current("已结束，按 Enter 重新打开"),
        titled: (title) => runs(id, runsIn(title, shell)),
      });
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
