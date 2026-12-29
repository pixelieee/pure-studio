// The line at the end while a task runs: what the agent does at this moment, and how long the task has been going. A click
// opens the latest steps since its last words, with what it thinks now; those before have lines of their own.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Beat, Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { duration, linesOf } from "../words.ts";
import { Aloud } from "./aloud.tsx";
import { ranFor } from "./held.ts";
import { Look } from "./look.tsx";
import { parts, type Quiet, type Words } from "./parts.ts";
import { cutAfter } from "./risen.ts";
import { Latest } from "./steps.tsx";
import { halting, type Item, type Step, type Thread } from "./thread.ts";
import { told } from "./verbs.ts";
import { long, telling, writtenAs } from "./writes.ts";

/** A thought that still goes on is told by the line at the end, not by one that sums up what is over. */
export const settled = (i: Item): boolean => i.kind !== "thought" || i.took > 0;

/** A thought of which nothing is told has no row. */
export const worded = (i: Item): boolean => i.kind !== "thought" || !!i.text;

/** Between two quick steps there is a moment of thought: what is said stays long enough to be read. */
const HOLD_MS = 500;

function useHeld(verb: string, what: string): [string, string] {
  const [shown, setShown] = useState<[string, string]>([verb, what]);
  const since = useRef(0);
  useEffect(() => {
    if (shown[0] === verb && shown[1] === what) return;
    const timer = setTimeout(
      () => {
        since.current = performance.now();
        setShown([verb, what]);
      },
      Math.max(0, since.current + HOLD_MS - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [shown, verb, what]);
  return shown;
}

const runningOf = (end: Thread["items"][number] | undefined): Step | undefined =>
  end?.kind === "steps" ? end.steps.findLast((s) => s.state === "running") : undefined;

/** So long after its last words the main agent only waits for its workers. */
const QUIET_MS = 1500;

/** A thought that is over sooner is not shown while it goes on: it would only flash by. */
const BRIEF_MS = 700;

/** After so long without a word of the model the line says that it is waited for: else what stands still looks dead. */
const SILENT_MS = 5000;

/** Since when nothing has come from the model, 0 while something else goes on: a step, a new connection, or its workers. */
function useSilence({ items, writes }: Thread, workers: number): number {
  const came = useRef(Date.now());
  // biome-ignore lint/correctness/useExhaustiveDependencies: whatever comes begins the time anew
  useEffect(() => {
    came.current = Date.now();
  }, [items, writes]);
  const end = items.at(-1);
  return runningOf(end) || end?.kind === "note" || workers ? 0 : came.current;
}

/** What the agent does at this moment, as a verb and what it does it to. `workers`: so many still work for it. */
export function useDoing({ items, writes }: Thread, workers = 0): [string, string] {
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
  const waits = lang === "zh" ? `等 ${workers} 个 agent 做完` : `Waiting for ${workers} ${workers === 1 ? "agent" : "agents"}`;
  const does: [string, string] = step
    ? told(step, t)
    : telling(writes)
      ? writtenAs(writes, t)
      : end?.kind === "note" && end.note === "retry"
        ? [t("正在重新连接"), ""]
        : said && quiet && workers
          ? [waits, ""]
          : [t(end?.kind === "text" ? "回复中" : "思考中"), ""];
  return useHeld(...does);
}

/** The task that runs is what came after the end of the one before; a message sent into it does not divide it. */
export const isEnd = (i: Item): boolean => i.kind === "end" || (i.kind === "note" && i.note !== "retry");

/** The series of thoughts and steps that the running task has at its end, if it ends in one. */
export function atEnd(items: readonly Item[]): { id: number; run: (Quiet | Words)[] } | null {
  const end = parts(items.slice(items.findLastIndex(isEnd) + 1)).at(-1);
  return end?.run ? { id: end.id, run: end.run.filter(worded) } : null;
}

/**
 * `opened`: the series, by its number, that the user has open. It stays open when words of the agent end it. `risen`: so many
 * rows of it stand above the plan already.
 */
export function Now({
  thread,
  workers,
  risen,
  opened,
  setOpened,
}: {
  thread: Thread;
  workers: number;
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
  const thinks = end?.kind === "thought" && !end.took && end.text.trim() ? end : null;
  const writes = !step && telling(thread.writes) ? thread.writes : null;
  /** What a command has printed so far. */
  const prints = step?.output.trim() ? step : null;
  const open = run.length > 0 && opened === series!.id;
  const doing = useDoing(thread, workers);
  const took = duration(ranFor(thread, thread.began, now), lang);
  const silent = useSilence(thread, workers);
  const waited = silent && !halting(thread) ? now - silent : 0;
  const stepFor = step && !halting(thread) ? ranFor(thread, step.began, now) : 0;
  const [label, what] = halting(thread) ? [t("正在停止"), ""] : doing;
  return (
    <div className="going">
      <div className="now-and">
        <button type="button" className="now" disabled={!run.length} aria-expanded={open} onClick={() => setOpened(open ? 0 : series!.id)}>
          <Beat />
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
          {run.length > 0 && <Icon name="next" size={14} />}
        </button>
        {thread.pages.agent && steps.some((s) => s.deed) && <Look known={thread.pages.agent} />}
      </div>
      <Motion on={open} kind="grow">
        <Latest items={run} writes={writes} />
      </Motion>
      {/* In the list it stands below its own row: it goes from here at once, so that it is not there twice. */}
      {!open && (
        <>
          <Motion on={!!thinks && now - thinks.began >= BRIEF_MS} kind="grow">
            {thinks && <Aloud key={thinks.id} text={thinks.text} open={() => setOpened(series!.id)} />}
          </Motion>
          <Motion on={!!prints} kind="grow">
            {prints && <Aloud key={prints.id} text={prints.output} code label="输出" open={() => setOpened(series!.id)} />}
          </Motion>
          <Motion on={long(writes ?? undefined)} kind="grow">
            {writes && <Aloud key={writes.what} text={writes.text} code open={() => run.length && setOpened(series!.id)} />}
          </Motion>
        </>
      )}
    </div>
  );
}
