// The workers a message was shared among, in the conversation: one row each, which opens the worker's own conversation.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { front, useStore } from "../state/state.ts";
import { openWorker } from "../state/view.ts";
import type { Mate } from "../talk/thread.ts";
import { duration } from "../words.ts";
import { useNow } from "./now.ts";
import { doing, Mark, Sign } from "./worker.tsx";

/** `mates` is what the conversation keeps of them; the swarm knows more while it is still the one at work. */
export function Team({ mates }: { mates: Mate[] }): ReactNode {
  const { t, lang } = useWords();
  const task = front(useStore());
  const working = mates.some((m) => m.state === "working");
  const now = useNow(working);
  if (!task) return null;
  return (
    <section className="team" aria-label={t("Swarm")}>
      {mates.map((m, i) => {
        const w = task.swarm.workers.find((x) => x.name === m.name && x.began === m.began);
        const state = w?.state ?? m.state;
        return (
          <button
            key={m.name}
            type="button"
            className={`is-${state}`}
            disabled={!task.talks?.[m.name]}
            onClick={() => openWorker(task.id, m.name)}
          >
            <Mark of={i} size={26} />
            <b className="cut">{m.name}</b>
            <span className="cut">{w && doing(w, t, lang)}</span>
            <Sign state={state} />
            <time>{duration((m.ended || now) - m.began, lang)}</time>
            <Icon name="next" size={14} />
          </button>
        );
      })}
    </section>
  );
}
