// What waits for the user. One card at a time: the first that came.
import type { ReactNode } from "react";
import type { OwnAsk } from "../../../shared/own-asks.ts";
import { Motion } from "../../parts/motion.tsx";
import type { Task } from "../../state/state.ts";
import { Approval } from "./approval-card.tsx";
import { LoginCard } from "./login-card.tsx";
import { ProgramAsk } from "./program-card.tsx";
import { Questions } from "./questions-card.tsx";
import { TabCard } from "./tab-card.tsx";

function Own({ task, ask }: { task: string; ask: OwnAsk }): ReactNode {
  if (ask.kind === "tab") return <TabCard task={task} ask={ask} />;
  if (ask.kind === "login") return <LoginCard task={task} ask={ask} />;
  return <ProgramAsk task={task} ask={ask} />;
}

/** `worker`: only what this one asks. */
export function Asks({ task, worker }: { task: Task; worker?: string }): ReactNode {
  const ask = task.thread.asks.find((a) => !worker || `${a.agent}/`.startsWith(`agent/${worker}/`));
  return (
    <Motion on={!!ask} kind="grow">
      {ask?.kind === "approve" && <Approval key={ask.id} task={task} ask={ask} />}
      {ask?.kind === "own" && <Own key={ask.id} task={task.id} ask={ask.about} />}
      {ask?.kind === "question" && <Questions key={ask.id} task={task} ask={ask} />}
    </Motion>
  );
}
