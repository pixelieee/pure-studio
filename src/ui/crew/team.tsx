// The workers a message was shared among, in the conversation: one row each, which opens the worker's own conversation.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { Motion } from "../parts/motion.tsx";
import { front, useStore } from "../state/state.ts";
import { openWorker, tabInFront } from "../state/view.ts";
import type { Mate } from "../talk/thread.ts";
import { duration } from "../words.ts";
import { Far } from "./far.tsx";
import { useNow } from "./now.ts";
import { doing, Sign } from "./worker.tsx";

/** More than these have a line above them that says how far they are, and that folds them; so do few beside the pane. */
const FEW = 6;

/** `mates` is what the conversation keeps of them; the swarm knows more while it is still the one at work. */
export function Team({ mates }: { mates: Mate[] }): ReactNode {
  const { t, lang } = useWords();
  const state = useStore();
  const task = front(state);
  const now = useNow(mates.some((m) => m.state === "working"));
  /** What the user chose; until then they are not listed twice, here and in the pane. */
  const [wish, setWish] = useState<boolean | null>(null);
  if (!task) return null;
  const many = mates.length > FEW;
  const beside = tabInFront(state)?.kind === "crew";
  const line = many || beside;
  const open = !line || (wish ?? !beside);
  const all = mates.map((m) => {
    const w = task.swarm.workers.find((x) => x.name === m.name && x.began === m.began);
    return { ...m, w, state: w?.state ?? m.state };
  });
  return (
    <section className="team" aria-label={t("Swarm")}>
      {line && (
        <button type="button" className="all" aria-expanded={open} onClick={() => setWish(!open)}>
          <Icon name="crew" size={16} />
          <Far workers={all} />
          <Icon name="next" size={14} />
        </button>
      )}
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
            <span className="cut">{m.w && doing(m.w, t, lang)}</span>
            <Sign state={m.state} />
            <time>{duration((m.ended || now) - m.began, lang)}</time>
            <Icon name="next" size={14} />
          </button>
        ))}
      </Motion>
    </section>
  );
}
