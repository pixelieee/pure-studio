// The agents of a swarm as drops of water. In that of the main agent the water stands as high as the work is far; that
// of a worker has a ring for its state, the tool in its hand, and a ripple for each thing it does.
import type { CSSProperties, ReactNode } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { iconOf } from "../talk/labels/tool-icon.ts";
import type { Worker } from "./swarm.ts";

/** One length of the swell, twice as wide as the drop, so that it can go on without an end. */
const SWELL = "M0 6Q25 0 50 6T100 6T150 6T200 6V12H0z";

/** `heard`: the last message that came back to it; each makes a ripple once it has arrived. */
export function Lead({ done, all, live, heard }: { done: number; all: number; live: boolean; heard: number }): ReactNode {
  const share = all ? done / all : 0;
  return (
    <span className={live ? "drop lead is-live" : "drop lead"} style={{ "--full": share } as CSSProperties}>
      {heard > 0 && <i key={heard} className="ripple" />}
      <span className="glass">
        <span className="tide">
          <svg aria-hidden="true" viewBox="0 0 200 12" preserveAspectRatio="none">
            <path d={SWELL} />
          </svg>
          <svg aria-hidden="true" viewBox="0 0 200 12" preserveAspectRatio="none">
            <path d={SWELL} />
          </svg>
        </span>
        {all > 0 && <b>{`${done}/${all}`}</b>}
      </span>
    </span>
  );
}

/** `of`: the place of the worker among them all. */
export function Drop({ worker: w, of }: { worker: Worker | undefined; of: number }): ReactNode {
  const { t } = useWords();
  const step = w?.steps.at(-1);
  const state = w?.state ?? "queued";
  const badge =
    state === "done"
      ? (["ok", "完成"] as const)
      : state === "failed"
        ? (["x", "失败"] as const)
        : state === "waiting"
          ? (["hand", "待确认"] as const)
          : state === "working"
            ? ([step ? iconOf(step.tool) : "idea", "运行中"] as const)
            : null;
  return (
    <span
      className="drop"
      style={{ "--tint": `var(--w${((of + Math.floor(of / 4)) % 4) + 1})`, "--turn": `${(of % 5) * -0.7}s` } as CSSProperties}
    >
      {state === "working" && <i key={step?.id ?? ""} className="ripple" />}
      <svg aria-hidden="true" viewBox="0 0 52 52" className="ring">
        <circle cx="26" cy="26" r="25" />
        <circle cx="26" cy="26" r="25" pathLength={100} className="turns" />
      </svg>
      <Mark of={of} size={44} />
      {badge && (
        <span key={badge[0]} className="holds" role="img" aria-label={t(badge[1])}>
          <Icon name={badge[0]} size={12} />
        </span>
      )}
    </span>
  );
}
