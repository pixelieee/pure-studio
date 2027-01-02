// What goes along with a running task below all that it says: its plan and its workers. What is said, by the agent or the
// user, comes in above them, so that neither moves. Once the task is over they are kept in the turn they were for.
import type { ReactNode } from "react";
import { Team } from "../../crew/team.tsx";
import { Motion } from "../../parts/motion.tsx";
import type { Item } from "../thread.ts";
import { Plan } from "./plan.tsx";

/** `items`: those of the running task. */
export function Standing({ items }: { items: readonly Item[] }): ReactNode {
  const users = items.filter((i) => i.kind === "user");
  const todos = users.findLast((u) => u.todos)?.todos;
  const teams = users.filter((u) => u.team);
  return (
    <>
      <Motion on={!!todos} kind="grow">
        {todos && <Plan todos={todos} running last />}
      </Motion>
      {teams.map((u) => (
        <Team key={u.id} mates={u.team!} />
      ))}
    </>
  );
}
