// The line at the end while a task runs: what the agent does at this moment, how long the task has been going, and
// below it the last of what it thinks or of what a command prints.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Beat } from "../parts/icons.tsx";
import { duration } from "../words.ts";
import { Prose } from "./prose.tsx";
import type { Thread } from "./thread.ts";
import { verbOf } from "./verbs.ts";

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
    <div className="hang">
      <div ref={box} className={cut ? "glimpse faded" : "glimpse"}>
        {children}
      </div>
    </div>
  );
}

/** How much of a command's output is looked at for its last lines. */
const LAST = 1200;

export function Now({ thread }: { thread: Thread }): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const end = thread.items.at(-1);
  const step = end?.kind === "steps" ? end.steps.findLast((s) => s.state === "running") : undefined;
  const thinks = end?.kind === "thought" && !end.took ? end.text : "";
  const prints = step?.output.trimEnd().slice(-LAST) ?? "";
  const label = t(step ? verbOf(step.tool) : end?.kind === "text" ? "回复中" : "思考中");
  return (
    <div className="going">
      <div className="now">
        <Beat />
        <span className="shine" data-text={label}>
          {label}
        </span>
        {step && <span className="mono cut">{step.what || step.tool}</span>}
        {thread.began > 0 && <span className="time">{duration(now - thread.began, lang)}</span>}
      </div>
      {thinks && (
        <Tail mark={thinks}>
          <Prose text={thinks} live />
        </Tail>
      )}
      {prints && (
        <Tail mark={prints}>
          <pre>{prints}</pre>
        </Tail>
      )}
    </div>
  );
}
