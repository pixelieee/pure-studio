// The workers as a list: the part each was given, and what it does now or what came of it.
import { memo, type ReactNode } from "react";
import { useWords } from "../context.ts";
import { duration } from "../words.ts";
import { useNow } from "./now.ts";
import { busy, type Worker } from "./swarm.ts";
import { doing, Mark, Sign } from "./worker.tsx";

/** How long it took, or has been at it. */
function Took({ worker }: { worker: Worker }): ReactNode {
  const { lang } = useWords();
  const now = useNow(busy(worker));
  return <time>{duration((worker.ended || now) - worker.began, lang)}</time>;
}

export const Member = memo(function Member({
  worker,
  place,
  part,
  near,
  over,
  on,
  pick,
  children,
}: {
  worker: Worker;
  /** Its place among the workers, which is its mark. */
  place: number;
  part: string;
  near: boolean;
  over: (name: string) => void;
  on: boolean;
  pick: (name: string) => void;
  children?: ReactNode;
}): ReactNode {
  const { t, lang } = useWords();
  const { name, state } = worker;
  return (
    <li className={near ? "is-near" : ""} onPointerEnter={() => over(name)} onPointerLeave={() => over("")}>
      <button type="button" className={`member is-${state}`} aria-pressed={on} onClick={() => pick(name)}>
        <Mark of={place} size={22} />
        <span className="who">
          <b className="cut">{name}</b>
          <Took worker={worker} />
          <Sign key={state} state={state} />
        </span>
        {part && <span className="part">{part}</span>}
        <span className="now-at">{doing(worker, t, lang)}</span>
      </button>
      {children}
    </li>
  );
});
