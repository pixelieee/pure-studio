// What one worker looks like wherever it is named: its mark, its state as a sign, and what it does in a few words.
import type { CSSProperties, ReactNode } from "react";
import { useWords } from "../context.ts";
import { Icon, Spinner } from "../parts/icons.tsx";
import { verbOf } from "../talk/verbs.ts";
import { duration, type T } from "../words.ts";
import type { Worker, WorkerState } from "./swarm.ts";

/** The main agent's mark, then those of its workers, by turns. Drawn in a square of 20. */
const MARKS = [
  "M2.5 9.3a7.5 7.5 0 0 1 15 0zM4.2 10.9h11.6a6 6 0 0 1-11.6 0z",
  "M9.4 9.4H6.2a3.2 3.2 0 1 1 3.2-3.2zM10.6 9.4V6.2a3.2 3.2 0 1 1 3.2 3.2zM10.6 10.6h3.2a3.2 3.2 0 1 1-3.2 3.2zM9.4 10.6v3.2a3.2 3.2 0 1 1-3.2-3.2z",
  "M3 3a7 7 0 0 1 0 14zM17 3a7 7 0 0 0 0 14z",
  "M3.2 9.6V3.2a6.4 6.4 0 0 1 6.4 6.4zM10.4 3.2h6.4a6.4 6.4 0 0 1-6.4 6.4zM16.8 10.4v6.4a6.4 6.4 0 0 1-6.4-6.4zM9.6 16.8H3.2a6.4 6.4 0 0 1 6.4-6.4z",
  "M2.3 10a5 5 0 1 0 10 0 5 5 0 1 0-10 0zM7.7 10a5 5 0 1 0 10 0 5 5 0 1 0-10 0z",
];
const KINDS = MARKS.length - 1;

/**
 * Tells the workers of a task apart. `of`: the place of the worker among them, -1 for the main agent. After four the
 * shapes come again, each in the colour of another. A ring goes round it while it is `busy`.
 */
export function Mark({ of, size, busy = false }: { of: number; size: number; busy?: boolean }): ReactNode {
  const shape = of < 0 ? 0 : (of % KINDS) + 1;
  const tint = of < 0 ? "var(--ink)" : `var(--w${((of + Math.floor(of / KINDS)) % KINDS) + 1})`;
  return (
    <span className={busy ? "mark busy" : "mark"} style={{ "--size": `${size}px`, color: tint } as CSSProperties} aria-hidden="true">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" fillRule="evenodd">
        <path d={MARKS[shape]} />
      </svg>
    </span>
  );
}

/** The state of a worker as a sign. Each has a shape of its own, so none depends on its colour. */
export function Sign({ state }: { state: WorkerState }): ReactNode {
  const { t } = useWords();
  if (state === "working") return <Spinner label={t("运行中")} />;
  const label = t(state === "waiting" ? "待确认" : state === "failed" ? "失败" : state === "done" ? "完成" : "已停止");
  return (
    <span className={`sign is-${state}`} role="img" aria-label={label} title={label}>
      {state === "done" && <Icon name="ok" size={14} />}
      {state === "failed" && <Icon name="x" size={14} />}
    </span>
  );
}

const fileOf = (what: string) => (/^[^\s]+[\\/][^\\/\s]+$/.test(what) ? what.split(/[\\/]/).at(-1)! : what);

/** What a worker does at this moment, or how it ended. */
export function doing(w: Worker, t: T, lang: "zh" | "en"): string {
  if (w.state === "waiting") return t("等待你确认");
  if (w.state === "failed") return w.error || t("失败");
  if (w.state === "stopped") return t("已停止");
  if (w.state === "done") return (lang === "zh" ? "用时 " : "Took ") + duration(w.ended - w.began, lang);
  const step = w.steps.findLast((s) => s.state === "running");
  return step ? `${t(verbOf(step.tool))} ${fileOf(step.what) || step.tool}` : t(w.said ? "回复中" : "思考中");
}

/** The time since the first worker began, or that one took, as a clock shows it. */
export const clock = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
