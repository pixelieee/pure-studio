// What the agent thought and did, set apart from its words: each has its icon in a column of its own, the text of it
// stands in from the edge, and what a line opens hangs on a thin line below its icon.
import { type ReactNode, useContext, useEffect, useState } from "react";
import { boardTool } from "../../shared/board-tools.ts";
import { pageTool } from "../../shared/browser.ts";
import { computerTool } from "../../shared/computer.ts";
import { Code } from "../code/code.tsx";
import { useWords } from "../context.ts";
import { FileLink } from "../pane/file-name.tsx";
import { Icon, type IconName, Spinner, Swap } from "../parts/icons.tsx";
import { baseName, nameAmong } from "../parts/path.ts";
import { Count } from "../review/count.tsx";
import { Lines } from "../review/lines.tsx";
import { duration, tally } from "../words.ts";
import { Fold, Wanted } from "./fold.tsx";
import { langOf, linesRead, shellOf } from "./output.ts";
import type { Quiet, Words } from "./parts.ts";
import { CopyButton, Prose } from "./prose.tsx";
import type { Step } from "./thread.ts";
import { Thumbs } from "./thumbs.tsx";
import { told } from "./verbs.ts";

/** Tools whose step is about one file. */
const ON_FILES = ["read", "edit", "write"];

const ICONS: Record<string, IconName> = {
  read: "file",
  ls: "folder",
  grep: "find",
  glob: "find",
  edit: "pen",
  write: "pen",
  delete: "pen",
  move: "pen",
  shell: "term",
  agent: "crew",
  skill: "book",
  web_search: "web",
  web_fetch: "web",
};
const iconOf = (tool: string): IconName =>
  ICONS[tool] ?? (pageTool(tool) ? "web" : computerTool(tool) ? "app" : boardTool(tool) ? "pen" : "tool");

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

/** What an edit did, or what the tool gave back. */
function Result({ step }: { step: Step }): ReactNode {
  const { t, lang } = useWords();
  const output = step.output.trim();
  if (step.change && step.state === "done")
    return (
      <div className="change slab">
        <div className="lines scroll">
          <Lines rows={step.change} path={step.what} />
        </div>
      </div>
    );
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
      {(output || (!step.pictures && step.state !== "running")) && (
        <div className={shell ? "output bare" : "output slab"}>
          {output ? <Code text={output} lang={langOf(output)} /> : <pre className="no-output">{t("没有输出")}</pre>}
          {output && <CopyButton text={output} />}
        </div>
      )}
      {shell && <How step={step} />}
      {step.pictures && <Thumbs pictures={step.pictures} />}
    </>
  );
}

/** `among`: the files of the steps around it. One of the same name as another says where it lies. */
export function StepRow({ step, among = [] }: { step: Step; among?: readonly string[] }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const [verb, what] = told(step, t);
  const count = (kind: "add" | "del") => step.change?.filter((r) => r.kind === kind).length ?? 0;
  return (
    <div>
      <div className="step">
        <Icon name={iconOf(step.tool)} size={15} />
        {step.title ? <span className="cut">{verb}</span> : <span>{verb}</span>}
        {step.title ? null : onFile(step) ? (
          <FileLink path={what} text={nameAmong(what, among)} className="cut" />
        ) : (
          <span className={step.what && !step.deed && !step.use ? "mono cut" : "cut"}>{what}</span>
        )}
        {step.change && step.state === "done" && <Count added={count("add")} removed={count("del")} />}
        {step.state === "running" && <Spinner label={t("运行中")} />}
        <Fate step={step} />
        <Exit step={step} />
        <button type="button" className="over" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${verb} ${what}`.trim()}>
          <Icon name="next" size={14} />
        </button>
      </div>
      <Fold open={open} has={(words) => has(step, words)}>
        <Result step={step} />
      </Fold>
    </div>
  );
}

/** Its first words, without the marks of Markdown. */
const beginning = (text: string): string => (text.trim().split("\n", 1)[0] ?? "").replace(/^#+\s*|\*\*|`/g, "");

/**
 * What the agent thought between its steps: a row that opens, as they are. `alone`: the line above it opened it, and it
 * stays open when steps follow. `live`: it goes on.
 */
function Thought({ text, took, alone, live }: { text: string; took: number; alone: boolean; live: boolean }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(alone);
  const words = useContext(Wanted);
  if (alone)
    return (
      <div className="thought">
        <Icon name="idea" size={15} />
        <Prose text={text} live={live} />
      </div>
    );
  return (
    <div>
      <button type="button" className="step" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("思考")}>
        <Icon name="idea" size={15} />
        <span>{t("思考")}</span>
        {/* What stands below it, or is found there, is not said twice. */}
        <span className="cut">{open || (words && text.toLowerCase().includes(words)) ? "" : beginning(text)}</span>
        {took >= 1000 && <span className="fate">{duration(took, lang)}</span>}
        <Icon name="next" size={14} />
      </button>
      <Fold open={open} has={(words) => text.toLowerCase().includes(words)}>
        <div className="thought unfolded">
          <Prose text={text} live={live} />
        </div>
      </Fold>
    </div>
  );
}

/** What the agent said on the way, in the colour of its words. */
const Remark = ({ text }: { text: string }): ReactNode => (
  <div className="thought passing">
    <Prose text={text} />
  </div>
);

/** Several kinds of steps have an icon of their own, so that it does not change with every step. */
const sign = (steps: Step[]): IconName => {
  const icons = new Set(steps.map((s) => iconOf(s.tool)));
  return icons.size > 1 ? "tool" : ([...icons][0] ?? "idea");
};

/** What is over of a series of steps. What the agent would remember is no work: that is asked about under the answer. */
const past = (steps: Step[]): Step[] => steps.filter((s) => s.state !== "running" && s.tool !== "remember");

/** A series, one row each. `running`: also what is under way. */
export function Rows({ items, running = false }: { items: (Quiet | Words)[]; running?: boolean }): ReactNode {
  const those = (steps: Step[]) => (running ? steps.filter((s) => s.tool !== "remember") : past(steps));
  const files = items.flatMap((i) => (i.kind === "steps" ? those(i.steps).filter(onFile) : [])).map((s) => s.what);
  return items.map((i) =>
    i.kind === "thought" ? (
      <Thought key={i.id} text={i.text} took={i.took} alone={items.length === 1} live={running && !i.took} />
    ) : i.kind === "text" ? (
      <Remark key={i.id} text={i.text} />
    ) : (
      those(i.steps).map((s) => <StepRow key={s.id} step={s} among={files} />)
    ),
  );
}

/** Thoughts and steps one after the other: one line that says what they were, and all of them on a click. */
export function Run({ items, unfold }: { items: (Quiet | Words)[]; unfold: boolean }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(unfold);
  // What is under way is told by the line at the end, or by the question.
  const over = items.flatMap((i) => (i.kind === "steps" ? past(i.steps) : []));
  const thoughts = items.filter((i) => i.kind === "thought");
  if (!over.length && !thoughts.length) return null;
  // One step needs no line above it that says there was one.
  const [one] = over;
  const last = over.at(-1);
  if (one && over.length === 1 && !thoughts.length && items.length === 1) return <StepRow step={one} />;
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
      <Fold open={open} boxed>
        <Rows items={items} />
      </Fold>
    </div>
  );
}
