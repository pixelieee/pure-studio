// The workers one below the other, each with its time: when it began, how long it went on beside the others, and a dot
// for each thing it did.
import type { CSSProperties, ReactNode } from "react";
import { useWords } from "../context.ts";
import { Mark } from "../parts/mark.tsx";
import { useNow } from "./now.ts";
import { busy, type Worker } from "./swarm.ts";
import { Sign, Took } from "./worker.tsx";

/** Dots closer than so many hundredths of the whole are one. */
const CLOSE = 0.8;

/** `parts`: what each was given. `at`: the moment looked back at, 0 is now. `ends`: when the last of them was done, 0 while one works. */
export function Lanes({
  names,
  workers,
  parts,
  near,
  over,
  picked,
  pick,
  at,
  ends,
}: {
  names: readonly string[];
  workers: readonly Worker[];
  parts: ReadonlyMap<string, string>;
  near: string;
  over: (name: string) => void;
  picked: string;
  pick: (name: string) => void;
  at: number;
  ends: number;
}): ReactNode {
  const { lang } = useWords();
  const now = useNow(!at && workers.some(busy));
  const from = Math.min(...workers.flatMap((w) => (w.began ? [w.began] : [])));
  const to = Math.max(ends || now, from + 1000);
  const share = (time: number) => (Math.min(Math.max(time - from, 0), to - from) / (to - from)) * 100;
  return names.map((name, i) => {
    const w = workers.find((x) => x.name === name);
    const part = parts.get(name) || w?.title;
    const begins = share(w?.began ?? 0);
    const wide = Math.max(share(w?.ended || at || now) - begins, 0.6);
    let last = -CLOSE;
    const dots = (w?.steps ?? []).flatMap((s) => {
      const x = share(s.began);
      if (x - last < CLOSE || s.began < (w?.began ?? 0)) return [];
      last = x;
      return [{ id: s.id, x }];
    });
    return (
      <li key={name}>
        <button
          type="button"
          className={`lane is-${w?.state ?? "queued"}${near === name ? " is-near" : ""}`}
          aria-pressed={picked === name}
          disabled={!w?.began}
          style={{ "--tint": `var(--w${((i + Math.floor(i / 4)) % 4) + 1})` } as CSSProperties}
          onPointerEnter={() => over(name)}
          onPointerLeave={() => over("")}
          onClick={() => pick(name)}
        >
          <Mark of={i} size={22} />
          <b className="cut">{name}</b>
          <span className="cut part">{part}</span>
          {w && <Took worker={w} at={at} />}
          {w && <Sign key={w.state} state={w.state} />}
          <span className="time-of" aria-hidden="true">
            {!!w?.began && <i style={{ left: `${begins}%`, width: `${wide}%` }} />}
            {dots.map((d) => (
              <s key={d.id} style={{ left: `${d.x}%` }} />
            ))}
          </span>
          {!w?.began && <span className="unseen">{lang === "zh" ? "还没有开始" : "Not started"}</span>}
        </button>
      </li>
    );
  });
}
