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
import { useStay } from "../talk/stay.ts";
import { saidIn } from "./lines.ts";
import { changedBy, proposed, waitingOf } from "./proposed.ts";
import { Suggested } from "./suggestion.tsx";

export function Offer(): ReactNode {
  const state = useStore();
  const { t } = useWords();
  const task = state.worker ? undefined : front(state);
  const project = task?.project ?? "";
  const texts = task && !task.thread.running ? proposed(task.thread.items) : [];
  const [saved, setSaved] = useState<{ of: string; is: Memory["saved"] }>();
  /** Being taken back, and taken back: for which turn. */
  const [back, setBack] = useState({ of: "", works: false });
  // Only pure knows which of them it took, and which still wait. A task that rests is not woken for it.
  const asked = texts.join("\n");
  const live = task?.live ? task : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked once for each turn, not whenever the task changes
  useEffect(() => {
    if (!asked) return;
    if (!live) return void loadMemory(project);
    void memoryOf(live).then(
      (m) => setSaved({ of: live.id, is: m.saved }),
      () => {},
    );
  }, [asked, project, live?.id]);
  const mine = waitingOf(texts, state.memory[project]?.suggestions ?? []);
  const done = changedBy(texts, saved?.of === live?.id ? saved?.is : undefined);
  const line = useRef<HTMLDivElement>(null);
  const undone = !done && !!asked && back.of === asked && !back.works;
  const some = !!done || undone || mine.length > 0;
  useStay(line, some);
  if (!some) return null;
  const takeBack = async (n: number) => {
    setBack({ of: asked, works: true });
    const came = await changeMemory(project, { type: "undo_memory", n }, live?.id);
    setSaved(undefined);
    setBack({ of: "refused" in came ? "" : asked, works: false });
    if ("refused" in came) set({ trouble: came.refused });
  };
  return (
    <div ref={line} className="proposed rise">
      {done && (
        <div className="suggested">
          <Icon name="bookmark" size={15} />
          <p>
            <span className="how">{t(done.how)}</span>
            {exactLine(done.text)}
          </p>
          <span className="right">
            <button type="button" disabled={back.works} onClick={() => void takeBack(done.n)}>
              {t("撤销")}
            </button>
          </span>
        </div>
      )}
      {undone && (
        <div className="suggested" role="status">
          <Icon name="bookmark" size={15} />
          <p>
            <span className="how">{t("已撤销")}</span>
          </p>
        </div>
      )}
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
