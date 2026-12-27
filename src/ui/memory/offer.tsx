// Under the answer: what the agent would remember from this turn, until the user says yes or no, or goes on.
import { type ReactNode, useEffect, useRef } from "react";
import { changeMemory, loadMemory } from "../state/memory.ts";
import { front, useStore } from "../state/state.ts";
import { offerMemory } from "../state/undo.ts";
import { useStay } from "../talk/stay.ts";
import { saidIn } from "./lines.ts";
import { proposed, waitingOf } from "./proposed.ts";
import { Suggested } from "./suggestion.tsx";

export function Offer(): ReactNode {
  const state = useStore();
  const task = state.worker ? undefined : front(state);
  const project = task?.project ?? "";
  const texts = task && !task.thread.running ? proposed(task.thread.items) : [];
  // Only pure knows which of them it took, and which still wait.
  const asked = texts.join("\n");
  useEffect(() => {
    if (asked) void loadMemory(project);
  }, [asked, project]);
  const mine = waitingOf(texts, state.memory[project]?.suggestions ?? []);
  const line = useRef<HTMLDivElement>(null);
  useStay(line, mine.length > 0);
  if (!mine.length) return null;
  return (
    <div ref={line} className="proposed rise">
      {mine.map((s) => (
        <Suggested
          key={s.id}
          one={s}
          marked
          change={async (message) => {
            const came = await changeMemory(project, message);
            // Nothing here shows the new line, so the way back is offered.
            if ("now" in came && came.now.added) {
              const { level, line } = came.now.added;
              offerMemory({ project, text: saidIn(line).text, removed: false, back: { type: "forget", level, line } });
            }
            return came;
          }}
        />
      ))}
    </div>
  );
}
