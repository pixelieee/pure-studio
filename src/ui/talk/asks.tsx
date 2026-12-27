// What waits for the user. One card at a time: the first that came.
import type { ReactNode } from "react";
import { Motion } from "../parts/motion.tsx";
import type { Task } from "../state/state.ts";
import { Approval } from "./approval.tsx";
import { Questions } from "./questions.tsx";
import { TabCard } from "./tab-card.tsx";

/** `worker`: only what this one asks. */
export function Asks({ task, worker }: { task: Task; worker?: string }): ReactNode {
  const ask = task.thread.asks.find((a) => !worker || `${a.agent}/`.startsWith(`agent/${worker}/`));
  return (
    <Motion on={!!ask} kind="grow">
      {ask?.kind === "approve" && <Approval key={ask.id} task={task} ask={ask} />}
      {ask?.kind === "own" && ask.about.kind === "tab" && <TabCard key={ask.id} task={task.id} ask={ask.about} />}
      {ask?.kind === "question" && <Questions key={ask.id} task={task} ask={ask} />}
    </Motion>
  );
}
