// Under the answer: what the agent remembered in this turn, with the way back, and what it would remember, until the user
// says yes or no, or goes on.
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Memory } from "../../shared/config.ts";
import { useWords } from "../context.ts";
import { exactLine } from "../parts/exact.ts";
import { Icon } from "../parts/icons.tsx";
import { changeMemory, loadMemory, memoryOf } from "../state/memory.ts";
import { front, set, useStore } from "../state/state.ts";
import { offerMemory } from "../state/undo.ts";
import { useStay } from "../talk/scroll/keep-at-end.ts";
import { saidIn } from "./lines.ts";
import { changedBy, type Kept, proposed, waitingOf } from "./proposed.ts";
import { Suggested } from "./suggestion.tsx";

const NONE = { of: "", works: false, done: [] };

export function Offer(): ReactNode {
  const state = useStore();
  const { t } = useWords();
  const task = state.worker ? undefined : front(state);
  const project = task?.project ?? "";
  const texts = task && !task.thread.running ? proposed(task.thread.items) : [];
  const [saved, setSaved] = useState<{ of: string; is: Memory["saved"] }>();
  /** Whether one is being taken back, and those that were: for which turn. They stay in their place, so that no other button comes under the pointer. */
  const [back, setBack] = useState<{ of: string; works: boolean; done: Kept[] }>(NONE);
  // Only pure knows which of them it took, and which still wait. A task that rests is not woken for it.
  const asked = texts.join("\n");
  const live = task?.live ? task : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked once for each turn, not whenever the task changes
  useEffect(() => {
    if (!asked) return setBack(NONE); // the next turn may say the same words
    if (!live) return void loadMemory(project);
    void memoryOf(live).then(
      (m) => setSaved({ of: live.id, is: m.saved }),
      () => {},
    );
  }, [asked, project, live?.id]);
  const mine = waitingOf(texts, state.memory[project]?.suggestions ?? []);
  const done = changedBy(texts, saved?.of === live?.id ? saved?.is : undefined);
  const line = useRef<HTMLDivElement>(null);
  const undone = asked && back.of === asked ? back.done : [];
  const rows = [...done, ...undone].sort((a, b) => a.n - b.n);
  const some = rows.length > 0 || mine.length > 0;
  useStay(line, some);
  if (!some) return null;
  const takeBack = async (one: Kept) => {
    setBack({ of: asked, works: true, done: undone });
    const came = await changeMemory(project, { type: "undo_memory", n: one.n }, live?.id);
    if ("now" in came && live) setSaved({ of: live.id, is: came.now.saved });
    setBack({ of: asked, works: false, done: "refused" in came ? undone : [...undone, one] });
    if ("refused" in came) set({ trouble: came.refused });
  };
  return (
    <div ref={line} className="proposed rise">
      {rows.map((one) => (
        <div key={one.n} className="suggested" role="status">
          <Icon name="bookmark" size={15} />
          <p>
            <span className="how">{t(undone.includes(one) ? "已撤销" : one.how)}</span>
            {exactLine(one.text)}
          </p>
          {!undone.includes(one) && (
            <span className="right">
              <button type="button" disabled={back.works} onClick={() => void takeBack(one)}>
                {t("撤销")}
              </button>
            </span>
          )}
        </div>
      ))}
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
