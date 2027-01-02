// What the agent thought and did, set apart from its words: each has its icon in a column of its own, the text of it
// stands in from the edge, and what a line opens hangs on a thin line below its icon.
import { type ReactNode, useContext, useEffect, useState } from "react";
import { boardTool } from "../../../shared/board-tools.ts";
import { Code } from "../../code/code.tsx";
import { useWords } from "../../context.ts";
import { Prints, Standing, useCommand } from "../../pane/command.tsx";
import { FileLink } from "../../pane/file-name.tsx";
import { PaneIcon } from "../../pane/pane-icons.tsx";
import { CopyButton } from "../../parts/copy-button.tsx";
import { Icon, type IconName, Spinner, Swap } from "../../parts/icons.tsx";
import { baseName, nameAmong } from "../../parts/path.ts";
import { Count } from "../../review/count.tsx";
import { Lines } from "../../review/lines.tsx";
import { openBoard } from "../../state/board.ts";
import { duration, tally } from "../../words.ts";
import { iconOf } from "../labels/tool-icon.ts";
import { told } from "../labels/tool-label.ts";
import { Enlarge } from "../pictures/enlargeable.tsx";
import { Thumbs } from "../pictures/thumbnails.tsx";
import { Prose } from "../prose/prose.tsx";
import type { Step } from "../thread.ts";
import { beginning, type Quiet } from "../turn-parts.ts";
import { Fold, Wanted } from "./collapsible.tsx";
import { Aloud } from "./live-output.tsx";
import { langOf, linesRead, shellOf } from "./output.ts";
import { long, type Writes, writtenAs } from "./streaming-call.ts";

/** Tools whose step is about one file. */
const ON_FILES = ["read", "edit", "write"];

const onFile = (step: Step) => ON_FILES.includes(step.tool) && !!step.what;

/** Commands whose 1 is an answer and no failure: nothing was found, or two things differ. */
const ASKS = /^(?:git\s+)?(?:e?grep|rg|findstr|diff|cmp|fc|test|where|which)\b/;

/** A command that ended with anything but 0. */
const odd = (step: Step): boolean => step.code !== undefined && step.code !== 0 && step.state === "done";
const wrong = (step: Step): boolean =>
  odd(step) &&
  step.code !== null &&
  !(
    step.code === 1 &&
    ASKS.test(
      step.what
        .split(/&&|\|\||[|;\n]/)
        .at(-1)!
        .trim(),
    )
  );

function Exit({ step }: { step: Step }): ReactNode {
  const { t } = useWords();
  const command = useCommand(step.beside);
  if (command && !command.endedAt) return <span className="fate">{t("后台运行中")}</span>;
  if (command?.exitCode) return <span className="fate bad">{`${t("退出码")} ${command.exitCode}`}</span>;
  if (command?.stoppedBy) return <span className="fate">{t("已停止")}</span>;
  if (!odd(step)) return null;
  return <span className={wrong(step) ? "fate bad" : "fate"}>{step.code === null ? t("中途结束") : `${t("退出码")} ${step.code}`}</span>;
}

/** What is said of a step that did not simply end. */
const fateOf = (step: Step): "失败" | "已拒绝" | "已停止" | null =>
  step.state === "stopped" ? "已停止" : step.state === "failed" ? (step.refused ? "已拒绝" : "失败") : null;

function Fate({ step }: { step: Step }): ReactNode {
  const { t } = useWords();
  const fate = fateOf(step);
  return fate && <span className={fate === "失败" ? "fate bad" : "fate"}>{t(fate)}</span>;
}

/** How long a command has been running. */
function Going({ since }: { since: number }): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <p className="how">{[t("运行中"), ...(since ? [duration(now - since, lang)] : [])].join(" · ")}</p>;
}

/** How a command ended, and after how long. */
function How({ step }: { step: Step }): ReactNode {
  const { t, lang } = useWords();
  if (step.state === "running") return <Going since={step.began} />;
  const parts = [
    ...(step.code === undefined ? [] : [step.code === null ? t("中途结束") : `${t("退出码")} ${step.code}`]),
    ...(step.took >= 1000 ? [duration(step.took, lang)] : []),
  ];
  return parts.length ? <p className="how">{parts.join(" · ")}</p> : null;
}

/** A command longer than this may be cut off in its line, so it is looked through again where all of it stands. */
const SHORT = 60;

/** Whether what a step opens has the words. */
const has = (step: Step, words: string): boolean =>
  (step.change && step.state === "done" ? step.change.map((r) => (r.kind === "gap" ? "" : r.text)) : [step.output, step.what]).some((s) =>
    s.toLowerCase().includes(words),
  );

/** Done on the board, where it is seen: what the tool gave back is a list for the agent, and only a picture of it is shown. */
const onBoard = (step: Step): boolean => !!step.drawn && step.state === "done";

/** What an edit did, or what the tool gave back. */
function Result({ step }: { step: Step }): ReactNode {
  const { t, lang } = useWords();
  const beside = useCommand(step.beside);
  const output = step.output.trim();
  if (step.change && step.state === "done")
    return (
      <div className="change slab">
        <div className="lines scroll">
          <Lines rows={step.change} path={step.what} />
        </div>
      </div>
    );
  if (onBoard(step)) return step.pictures && <Thumbs pictures={step.pictures} />;
  const read = step.tool === "read" && step.state === "done" && linesRead(step.output);
  if (read)
    return (
      <div className="change slab">
        <div className="lines scroll">
          <Lines rows={read.rows} path={step.what} />
          {read.more > 0 && <p>{lang === "zh" ? `后面还有 ${read.more} 行` : `${read.more} more lines`}</p>}
        </div>
      </div>
    );
  const shell = step.tool === "shell";
  return (
    <>
      {shell && (
        <div className="output slab">
          <Code className={step.what.length > SHORT ? "typed long" : "typed"} text={step.what} lang={shellOf(step.what)} />
          <CopyButton text={step.what} />
        </div>
      )}
      {beside ? (
        <>
          <Prints command={beside} />
          <Standing command={beside} />
        </>
      ) : (
        (output || (!step.pictures && step.state !== "running")) && (
          <div className={shell ? "output bare" : "output slab"}>
            {output ? <Code text={output} lang={langOf(output)} /> : <pre className="no-output">{t("没有输出")}</pre>}
            {output && <CopyButton text={output} />}
          </div>
        )
      )}
      {shell && <How step={step} />}
      {step.pictures && <Thumbs pictures={step.pictures} />}
    </>
  );
}

/** So many pictures fit at the end of a line. */
const FEW = 3;

/** The pictures of steps in small, at the end of their line. Each opens; those that are only counted are among the others then. */
function Tinies({ pictures }: { pictures: readonly string[] }): ReactNode {
  const { t } = useWords();
  if (!pictures.length) return null;
  return (
    <div className="tinies">
      {pictures.map((p, i) => (
        <Enlarge key={i} src={p} className="glance" away={i > FEW}>
          <img src={p} alt={t("图")} hidden={i >= FEW} />
          {i === FEW && `+${pictures.length - FEW}`}
        </Enlarge>
      ))}
    </div>
  );
}

/** `among`: the files of the steps around it. One of the same name as another says where it lies. */
export function StepRow({ step, among = [] }: { step: Step; among?: readonly string[] }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const [verb, what] = told(step, t);
  const opens = !onBoard(step) || !!step.pictures;
  const count = (kind: "add" | "del") => step.change?.filter((r) => r.kind === kind).length ?? 0;
  return (
    <div>
      <div className="step">
        <Icon name={iconOf(step.tool)} size={15} />
        {step.title ? <span className="cut">{verb}</span> : <span>{verb}</span>}
        {step.title || !what ? null : onFile(step) ? (
          <FileLink path={what} text={nameAmong(what, among)} className="cut" />
        ) : (
          <span className={step.what && !step.deed && !step.use ? "mono cut" : "cut"}>{what}</span>
        )}
        {step.change && step.state === "done" && <Count added={count("add")} removed={count("del")} />}
        {step.state === "running" && <Spinner label={t("运行中")} />}
        <Fate step={step} />
        <Exit step={step} />
        {!opens && (
          <button type="button" className="over" onClick={() => openBoard(step.drawn?.pages)} aria-label={`${verb} ${what}`.trim()}>
            <PaneIcon name="board" size={14} />
          </button>
        )}
        {opens && (
          <button type="button" className="over" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${verb} ${what}`.trim()}>
            <Icon name="next" size={14} />
          </button>
        )}
        {!open && <Tinies pictures={step.pictures ?? []} />}
      </div>
      {step.state === "running" && !open && step.output.trim() && <Aloud code text={step.output} label="输出" open={() => setOpen(true)} />}
      {opens && (
        <Fold open={open} has={(words) => has(step, words)}>
          <Result step={step} />
        </Fold>
      )}
    </div>
  );
}

/**
 * What the agent thought: a row that opens, as the steps are, also where nothing else stands beside it: it can be long.
 * `live`: it goes on.
 */
function Thought({ text, took, live }: { text: string; took: number; live: boolean }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  const words = useContext(Wanted);
  return (
    <div>
      <button type="button" className="step" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("思考")}>
        <Icon name="idea" size={15} />
        <span>{t("思考")}</span>
        {/* What stands below it, or is found there, is not said twice. */}
        <span className="cut">{open || live || (words && text.toLowerCase().includes(words)) ? "" : beginning(text)}</span>
        {took >= 1000 && <span className="fate">{duration(took, lang)}</span>}
        <Icon name="next" size={14} />
      </button>
      {live && !open && text.trim() && <Aloud text={text} open={() => setOpen(true)} />}
      <Fold open={open} has={(words) => text.toLowerCase().includes(words)}>
        <div className="thought unfolded">
          <Prose text={text} live={live} />
        </div>
      </Fold>
    </div>
  );
}

/** The call that is being written: a row as the steps are, and below it the last lines, or all of it. */
function Writing({ writes }: { writes: Writes }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const [verb, what] = writtenAs(writes, t);
  return (
    <div>
      <button type="button" className="step" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name={iconOf(writes.tool)} size={15} />
        <span>{verb}</span>
        <span className={boardTool(writes.tool) ? "cut" : "mono cut"}>{baseName(what)}</span>
        <Spinner label={t("运行中")} />
        <Icon name="next" size={14} />
      </button>
      {!open && long(writes) && <Aloud code text={writes.text} open={() => setOpen(true)} />}
      <Fold open={open}>
        <pre className="thought unfolded mono">{writes.text}</pre>
      </Fold>
    </div>
  );
}

/** Several kinds of steps have an icon of their own, so that it does not change with every step. */
const sign = (steps: Step[]): IconName => {
  const icons = new Set(steps.map((s) => iconOf(s.tool)));
  return icons.size > 1 ? "tool" : ([...icons][0] ?? "idea");
};

/** What is over of a series of steps. What the agent would remember is no work: that is asked about under the answer. */
const past = (steps: Step[]): Step[] => steps.filter((s) => s.state !== "running" && s.tool !== "remember");

/** A series, one row each. `running`: also what is under way. */
function rowsOf(items: Quiet[], running = false): ReactNode[] {
  const those = (steps: Step[]) => (running ? steps.filter((s) => s.tool !== "remember") : past(steps));
  const files = items.flatMap((i) => (i.kind === "steps" ? those(i.steps).filter(onFile) : [])).map((s) => s.what);
  return items.flatMap((i) =>
    i.kind === "thought" ? (
      <Thought key={i.id} text={i.text} took={i.took} live={running && !i.took} />
    ) : (
      those(i.steps).map((s) => <StepRow key={s.id} step={s} among={files} />)
    ),
  );
}

/** The latest of a series that goes on; those before have risen (finished-steps.ts). `writes`: its next step. */
export const Latest = ({ items, writes }: { items: Quiet[]; writes: Writes | null }): ReactNode => (
  <div className="sofar boxed">
    <div className="recent">
      {rowsOf(items, true)}
      {writes && <Writing key={`writes ${writes.index}`} writes={writes} />}
    </div>
  </div>
);

/** Thoughts and steps one after the other: one line that says what they were, and all of them on a click. */
export function Run({ items, unfold }: { items: Quiet[]; unfold: boolean }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(unfold);
  const [asked, setAsked] = useState(unfold);
  // It may take in the list that the user has open.
  if (unfold !== asked) {
    setAsked(unfold);
    if (unfold) setOpen(true);
  }
  // What is under way is told by the line at the end, or by the question.
  const over = items.flatMap((i) => (i.kind === "steps" ? past(i.steps) : []));
  const thoughts = items.filter((i) => i.kind === "thought");
  if (!over.length && !thoughts.length) return null;
  // One step, or one thought, needs no line above it that says there was one.
  const [one] = over;
  const last = over.at(-1);
  if (one && over.length === 1 && !thoughts.length && items.length === 1) return <StepRow step={one} />;
  const [only] = thoughts;
  if (only && items.length === 1) return <Thought text={only.text} took={only.took} live={false} />;
  const done =
    one && over.length === 1
      ? told(one, t)
          .map((x) => (onFile(one) ? baseName(x) : x))
          .join(" ")
          .trim()
      : tally(over, lang);
  const failed = over.length > 1 ? over.filter((s) => s.state === "failed" && !s.refused).length : 0;
  const took = thoughts.reduce((sum, i) => sum + i.took, 0);
  const thought = thoughts.length > 0 && (!over.length || took >= 1000) ? t("思考") : "";
  return (
    <div className="run">
      <button
        type="button"
        className="step"
        title={thought && took >= 1000 ? `${t("思考")} ${duration(took, lang)}` : undefined}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Swap name={sign(over)} size={15} />
        <span className="cut">{[thought, done].filter(Boolean).join(" · ")}</span>
        {one && over.length === 1 && <Fate step={one} />}
        {last && (over.length === 1 || wrong(last)) && <Exit step={last} />}
        {failed > 0 && (
          // What failed and went well later is no cause for alarm.
          <span className={last?.state === "failed" ? "bad" : ""}>{lang === "zh" ? `${failed} 个失败` : `${failed} failed`}</span>
        )}
        <Icon name="next" size={14} />
      </button>
      {!open && <Tinies pictures={over.flatMap((s) => s.pictures ?? [])} />}
      <Fold open={open} boxed>
        {rowsOf(items)}
      </Fold>
    </div>
  );
}
