// The workers a message was shared among, in the conversation: one row each, which opens the worker beside it.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { front, useStore } from "../state/state.ts";
import { openCrew } from "../state/view.ts";
import type { Mate } from "../talk/thread.ts";
import { clock, doing, Mark, Sign } from "./worker.tsx";

/** `mates` is what the conversation keeps of them; the swarm knows more while it is still the one at work. */
export function Team({ mates }: { mates: Mate[] }): ReactNode {
  const { t, lang } = useWords();
  const task = front(useStore());
  const working = mates.some((m) => m.state === "working");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [working]);
  if (!task) return null;
  return (
    <section className="team" aria-label={t("协作")}>
      {mates.map((m, i) => {
        const w = task.swarm.workers.find((x) => x.name === m.name && x.began === m.began);
        const state = w?.state ?? m.state;
        return (
          <button key={m.name} type="button" className={`is-${state}`} disabled={!w} onClick={() => openCrew(task.id, m.name)}>
            <Mark of={i} size={26} />
            <b className="cut">{m.name}</b>
            <span className="cut">{state === "done" ? t("完成") : w && doing(w, t, lang)}</span>
            <Sign state={state} />
            <time>{clock(Math.max(0, (m.ended || now) - m.began))}</time>
            <Icon name="next" size={14} />
          </button>
        );
      })}
    </section>
  );
}
