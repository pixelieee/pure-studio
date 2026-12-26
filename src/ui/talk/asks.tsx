// What waits for the user. One card at a time: the first that came.
import type { ReactNode } from "react";
import { Motion } from "../parts/motion.tsx";
import type { Task } from "../state/state.ts";
import { Approval } from "./approval.tsx";
import { Questions } from "./questions.tsx";

export function Asks({ task }: { task: Task }): ReactNode {
  const ask = task.thread.asks[0];
  return (
    <Motion on={!!ask} kind="grow">
      {ask?.kind === "approve" && <Approval key={ask.id} task={task} ask={ask} />}
      {ask?.kind === "question" && <Questions key={ask.id} task={task} ask={ask} />}
    </Motion>
  );
}
