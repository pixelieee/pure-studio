// The line at the end while a task runs: what the agent does at this moment, how long the task has been going, and
// below it the last of what it thinks or of what a command prints. A click opens the steps since its last words; those
// before have lines of their own.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Beat, Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { duration } from "../words.ts";
import { Look } from "./look.tsx";
import { type Part, parts } from "./parts.ts";
import { Prose } from "./prose.tsx";
import { Rows } from "./steps.tsx";
import type { Item, Step, Thread } from "./thread.ts";
import { told } from "./verbs.ts";

/** A small window on something that grows: its end shows, what is older fades out above. */
function Tail({ children, mark }: { children: ReactNode; mark: unknown }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it has grown
  useLayoutEffect(() => {
    const b = box.current!;
    b.scrollTop = b.scrollHeight;
    setCut(b.scrollTop > 0);
  }, [mark]);
  return (
    <div className="lately">
      <div ref={box} className={cut ? "glimpse faded" : "glimpse"}>
        {children}
      </div>
    </div>
  );
}

/** A thought that still goes on shows below the line that says so. */
export const settled = (i: Item): boolean => i.kind !== "thought" || i.took > 0;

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

/** What the agent does at this moment, as a verb and what it does it to. */
export function useDoing({ items }: Thread): [string, string] {
  const { t } = useWords();
  const end = items.at(-1);
  const step = runningOf(end);
  const does: [string, string] = step ? told(step, t) : [t(end?.kind === "text" ? "回复中" : "思考中"), ""];
  return useHeld(...does);
}

/** The task that runs is what came after the end of the one before; a message sent into it does not divide it. */
export const isEnd = (i: Item): boolean => i.kind === "end" || (i.kind === "note" && i.note !== "retry");

/** How much of a command's output is looked at for its last lines. */
const LAST = 1200;

/** `opened`: the series, by its number, that the user has open. It stays open when words of the agent end it. */
export function Now({ thread, opened, setOpened }: { thread: Thread; opened: number; setOpened: (id: number) => void }): ReactNode {
  const { lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const { items } = thread;
  const series: Part | undefined = parts(items.slice(items.findLastIndex(isEnd) + 1)).at(-1);
  const run = series?.run?.filter(settled) ?? [];
  const steps = run.flatMap((i) => (i.kind === "steps" ? i.steps : []));
  const open = run.length > 0 && opened === series!.id;
  const end = items.at(-1);
  const step = runningOf(end);
  const thinks = end?.kind === "thought" && !end.took ? end.text : "";
  const prints = step?.output.trimEnd().slice(-LAST) ?? "";
  const [label, what] = useDoing(thread);
  return (
    <div className="going">
      <div className="now-and">
        <button type="button" className="now" disabled={!run.length} aria-expanded={open} onClick={() => setOpened(open ? 0 : series!.id)}>
          <Beat />
          <span key={label} className={step?.title === label ? "shine ink cut" : "shine ink"} data-text={label}>
            {label}
          </span>
          {what && (
            <span key={what} className={step?.deed || step?.use ? "cut ink" : "mono cut ink"}>
              {what}
            </span>
          )}
          {thread.began > 0 && <span className="time">{duration(now - thread.began, lang)}</span>}
          {run.length > 0 && <Icon name="next" size={14} />}
        </button>
        {thread.pages.agent && steps.some((s) => s.deed) && <Look known={thread.pages.agent} />}
      </div>
      <Motion on={open} kind="grow">
        <div className="sofar boxed">
          <Rows items={run} running />
        </div>
      </Motion>
      {thinks && !open && (
        <Tail mark={thinks}>
          <Prose text={thinks} live />
        </Tail>
      )}
      {prints && !open && (
        <Tail mark={prints}>
          <pre>{prints}</pre>
        </Tail>
      )}
    </div>
  );
}
