// The line at the end while a task runs: what the agent does at this moment, and how long the task has been going. A click
// opens the latest steps since its last words, with what it thinks now; those before have lines of their own.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Beat, Icon, Scribe } from "../../parts/icons.tsx";
import { Motion } from "../../parts/motion.tsx";
import { duration, linesOf } from "../../words.ts";
import { writesWith } from "../labels/tool-icon.ts";
import { told } from "../labels/tool-label.ts";
import { halting, type Item, type Step, type Thread } from "../thread.ts";
import { parts, type Quiet } from "../turn-parts.ts";
import { cutAfter } from "./finished-steps.ts";
import { Look } from "./go-to-page.tsx";
import { Latest } from "./steps.tsx";
import { long, telling, writtenAs } from "./streaming-call.ts";
import { ToBackground } from "./to-background.tsx";
import { ranFor } from "./working-time.ts";

/** A thought that still goes on is told by the line at the end, not by one that sums up what is over. */
export const settled = (i: Item): boolean => i.kind !== "thought" || i.took > 0;

/** A thought of which nothing is told has no row. */
export const worded = (i: Item): boolean => i.kind !== "thought" || !!i.text;

/** Stands for a series that has not begun: only a call is being written, after words of the agent. */
const COMING = -1;

/** A verb, what it does it to, and whether it is writing that. */
type Doing = [verb: string, what: string, pen: boolean];

/** Between two quick steps there is a moment of thought: what is said stays long enough to be read. */
const HOLD_MS = 500;

function useHeld([verb, what, pen]: Doing): Doing {
  const [shown, setShown] = useState<Doing>([verb, what, pen]);
  const since = useRef(0);
  useEffect(() => {
    if (shown[0] === verb && shown[1] === what && shown[2] === pen) return;
    const timer = setTimeout(
      () => {
        since.current = performance.now();
        setShown([verb, what, pen]);
      },
      Math.max(0, since.current + HOLD_MS - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [shown, verb, what, pen]);
  return shown;
}

const runningOf = (end: Thread["items"][number] | undefined): Step | undefined =>
  end?.kind === "steps" ? end.steps.findLast((s) => s.state === "running") : undefined;

/** So long after its last words the main agent only waits for its workers. */
const QUIET_MS = 1500;

/** After so long without a word of the model the line says that it is waited for: else what stands still looks dead. */
const SILENT_MS = 5000;

/** Since when nothing has come from the model, 0 while something else goes on: a step, a new connection, or its workers. */
function useSilence({ items, writes, packing }: Thread, workers: number): number {
  const came = useRef(Date.now());
  // biome-ignore lint/correctness/useExhaustiveDependencies: whatever comes begins the time anew
  useEffect(() => {
    came.current = Date.now();
  }, [items, writes, packing]);
  const end = items.at(-1);
  return packing || runningOf(end) || (end?.kind === "note" && !end.over) || workers ? 0 : came.current;
}

/** What the agent does at this moment. It may only wait for so many `workers`, or `commands` in its background. */
export function useDoing({ items, writes, waits: idle, packing }: Thread, workers = 0, commands = 0): Doing {
  const { t, lang } = useWords();
  const end = items.at(-1);
  const said = end?.kind === "text" ? end.text.length : 0;
  const [quiet, setQuiet] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each word that comes begins the time anew
  useEffect(() => {
    setQuiet(false);
    const timer = setTimeout(setQuiet, QUIET_MS, true);
    return () => clearTimeout(timer);
  }, [end?.id, said]);
  const step = runningOf(end);
  const waits = workers
    ? lang === "zh"
      ? `等 ${workers} 个 agent 做完`
      : `Waiting for ${workers} ${workers === 1 ? "agent" : "agents"}`
    : lang === "zh"
      ? `等 ${commands} 个后台命令结束`
      : `Waiting for ${commands} background ${commands === 1 ? "command" : "commands"}`;
  const does: [string, string] = packing
    ? [t("正在压缩对话"), ""]
    : step
      ? told(step, t)
      : idle && workers + commands
        ? [waits, ""]
        : telling(writes)
          ? writtenAs(writes, t)
          : end?.kind === "note" && end.note === "retry" && !end.over
            ? [t("正在重新连接"), ""]
            : said && quiet && workers + commands
              ? [waits, ""]
              : [t(end?.kind === "text" ? "回复中" : "思考中"), ""];
  return useHeld([...does, !packing && writesWith(step?.tool ?? (telling(writes) ? writes.tool : ""))]);
}

/** The task that runs is what came after the end of the one before; a message sent into it does not divide it. */
export const isEnd = (i: Item): boolean => i.kind === "end" || (i.kind === "note" && i.note !== "retry");

/** The series of thoughts and steps that the running task has at its end, if it ends in one. */
export function atEnd(items: readonly Item[]): { id: number; run: Quiet[] } | null {
  const end = parts(items.slice(items.findLastIndex(isEnd) + 1)).at(-1);
  return end?.run ? { id: end.id, run: end.run.filter(worded) } : null;
}

/**
 * `opened`: the series, by its number, that the user has open, or COMING. It stays open when words of the agent end it. `risen`: so many
 * rows of it stand above the plan already.
 */
export function Now({
  task,
  thread,
  workers,
  commands,
  risen,
  opened,
  setOpened,
}: {
  task: string;
  thread: Thread;
  workers: number;
  commands: number;
  risen: number;
  opened: number;
  setOpened: (id: number) => void;
}): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const { items } = thread;
  const series = atEnd(items);
  const run = cutAfter(series?.run ?? [], risen)[1];
  const steps = run.flatMap((i) => (i.kind === "steps" ? i.steps : []));
  const end = items.at(-1);
  const step = runningOf(end);
  const writes = !step && telling(thread.writes) ? thread.writes : null;
  const can = run.length > 0 || long(writes ?? undefined);
  const id = series?.id ?? COMING;
  const open = can && (opened === id || opened === COMING);
  // What was opened before the series began is that series.
  useEffect(() => {
    if (opened === COMING && id !== COMING) setOpened(id);
  }, [opened, id, setOpened]);
  const doing = useDoing(thread, workers, commands);
  const took = duration(ranFor(thread, thread.began, now), lang);
  const silent = useSilence(thread, workers + commands);
  const waited = silent && !halting(thread) ? now - silent : 0;
  const stepFor = !halting(thread) ? ranFor(thread, thread.packing || step?.began || 0, now) : 0;
  const [label, what, pen] = halting(thread) ? [t("正在停止"), "", false] : doing;
  return (
    <div className="going">
      <div className="now-and">
        <button type="button" className="now" disabled={!can} aria-expanded={open} onClick={() => setOpened(open ? 0 : id)}>
          {pen ? <Scribe /> : <Beat />}
          <span key={label} className={step?.title === label ? "shine ink cut" : "shine ink"} data-text={label}>
            {label}
          </span>
          {what && (
            <span key={what} className={step?.deed || step?.use || writes ? "cut ink" : "mono cut ink"}>
              {what}
            </span>
          )}
          {writes && long(writes) && <span className="time">{(lang === "zh" ? "已写 " : "") + linesOf(writes.lines, lang)}</span>}
          {waited >= SILENT_MS && (
            <span className="time">
              {lang === "zh" ? `等待模型响应 ${duration(waited, lang)}` : `waiting for the model for ${duration(waited, lang)}`}
            </span>
          )}
          {stepFor >= SILENT_MS && (
            <span className="time">{lang === "zh" ? `本步 ${duration(stepFor, lang)}` : `${duration(stepFor, lang)} on this`}</span>
          )}
          {/* All of the task, not only what the word before it says. */}
          {thread.began > 0 && <span className="time">{lang === "zh" ? `已用 ${took}` : `${took} so far`}</span>}
          {can && <Icon name="next" size={14} />}
        </button>
        {!halting(thread) && <ToBackground task={task} tool={step?.tool} ran={stepFor} />}
        {thread.pages.agent && steps.some((s) => s.deed) && <Look known={thread.pages.agent} />}
      </div>
      <Motion on={open} kind="grow">
        <Latest items={run} writes={writes} />
      </Motion>
    </div>
  );
}
