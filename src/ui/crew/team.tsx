// The workers a message was shared among, in the conversation: how far they are, with the way to the drawing of them all,
// and one row each, which opens the worker's own conversation.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { Motion } from "../parts/motion.tsx";
import { front, useStore } from "../state/state.ts";
import { openWorker } from "../state/tasks/workers.ts";
import { openTab, tabInFront } from "../state/view.ts";
import type { Mate } from "../talk/thread.ts";
import { duration } from "../words.ts";
import { Far } from "./far.tsx";
import { useNow } from "./now.ts";
import { doing, Sign } from "./worker.tsx";

/** More than so many are listed only when the user asks for it: the list would push the line above it out of sight. */
const FEW = 6;

/** `mates` is what the conversation keeps of them; the swarm knows more while it is still the one at work. */
export function Team({ mates }: { mates: Mate[] }): ReactNode {
  const { t, lang } = useWords();
  const state = useStore();
  const task = front(state);
  const now = useNow(mates.some((m) => m.state === "working"));
  /** What the user chose; until then a few are listed, and none twice, here and in the pane. */
  const [wish, setWish] = useState<boolean | null>(null);
  if (!task) return null;
  const beside = tabInFront(state)?.kind === "crew";
  const open = wish ?? (!beside && mates.length <= FEW);
  const all = mates.map((m) => {
    const w = task.swarm.workers.find((x) => x.name === m.name && x.began === m.began);
    return { ...m, w, state: w?.state ?? m.state };
  });
  // The pane draws the swarm at work now, or the last one: not those of before.
  const drawn = all.some((m) => m.w);
  return (
    <section className="team" aria-label={t("Swarm")}>
      <div className="all">
        <button type="button" aria-expanded={open} onClick={() => setWish(!open)}>
          <Icon name="crew" size={16} />
          <Far workers={all} />
          <Icon name="next" size={14} />
        </button>
        {drawn && !beside && (
          <button type="button" className="plain" onClick={() => openTab("crew")}>
            {t("查看 Swarm")}
          </button>
        )}
      </div>
      <Motion on={open} kind="grow">
        {all.map((m, i) => (
          <button
            key={m.name}
            type="button"
            className={`is-${m.state}`}
            disabled={!task.talks?.[m.name]}
            onClick={() => openWorker(task.id, m.name)}
          >
            <Mark of={i} size={26} />
            <b className="cut">{m.name}</b>
            <span className="cut">{m.w && doing(m.w, t, lang, task.swarm.workers)}</span>
            <Sign state={m.state} />
            <time>{m.began > 0 && duration((m.ended || now) - m.began, lang)}</time>
            <Icon name="next" size={14} />
          </button>
        ))}
      </Motion>
    </section>
  );
}
