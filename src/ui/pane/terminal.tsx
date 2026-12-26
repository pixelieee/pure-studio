// The terminal beside a task. What draws it is loaded when the first one opens.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "../context.ts";
import type { Task } from "../state/state.ts";

export function Terminal({ task: { id, project } }: { task: Task }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const said = useRef(t);
  said.current = t;
  useEffect(() => {
    const here = box.current!;
    let left = false;
    let leave = () => {};
    void import("./screen.ts").then(async ({ showScreen }) => {
      const off = await showScreen(here, id, project, () => said.current("已结束，按 Enter 重新打开"));
      if (left) off();
      else leave = off;
    });
    return () => {
      left = true;
      leave();
    };
  }, [id, project]);
  return <div ref={box} className="shell" />;
}
