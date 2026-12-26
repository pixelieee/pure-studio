// What the agent thought and did, set apart from its words: each has its icon in a column of its own, the text of it
// stands in from the edge, and what a line opens hangs on a thin line below its icon.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { FileLink } from "../pane/file-name.tsx";
import { Icon, type IconName, Swap } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { Count } from "../review/review.tsx";
import { duration, tally } from "../words.ts";
import { CopyButton, Prose } from "./prose.tsx";
import type { Item, Step } from "./thread.ts";
import { Thumbs } from "./thumbs.tsx";
import { verbOf } from "./verbs.ts";

export type Quiet = Extract<Item, { kind: "thought" | "steps" }>;

/** Tools whose step is about one file. */
const ON_FILES = ["read", "edit", "write"];

const ICONS: Record<string, IconName> = {
  read: "file",
  ls: "folder",
  grep: "find",
  glob: "find",
  edit: "pen",
  write: "pen",
  shell: "term",
  agent: "crew",
  skill: "book",
  web_search: "web",
  web_fetch: "web",
};
export const iconOf = (tool: string): IconName => ICONS[tool] ?? "tool";

/** What a step was about: a file by its name, a command as it was typed. */
function What({ step }: { step: Step }): ReactNode {
  const { what, tool } = step;
  if (!what) return <span className="cut">{tool}</span>;
  if (!ON_FILES.includes(tool)) return <span className="mono cut">{what}</span>;
  return <FileLink path={what} text={what.slice(Math.max(what.lastIndexOf("/"), what.lastIndexOf("\\")) + 1)} className="cut" />;
}

function StepRow({ step }: { step: Step }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const verb = t(verbOf(step.tool));
  const output = step.output.trim();
  return (
    <div>
      <div className="step">
        <Icon name={iconOf(step.tool)} size={15} />
        <span>{verb}</span>
        <What step={step} />
        {step.lines && step.state === "done" && <Count {...step.lines} />}
        {step.state === "failed" && <span className="bad">{t(step.refused ? "已拒绝" : "失败")}</span>}
        <button
          type="button"
          className="over"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`${verb} ${step.what || step.tool}`}
        >
          <Icon name="next" size={14} />
        </button>
      </div>
      <Motion on={open} kind="grow">
        <div className="hang">
          {(output || !step.pictures) && (
            <div className="output">
              <pre>
                {step.tool === "shell" && <b>{step.what}</b>}
                {output || <span>{t("没有输出")}</span>}
              </pre>
              {output && <CopyButton text={output} />}
            </div>
          )}
          {step.pictures && <Thumbs pictures={step.pictures} />}
        </div>
      </Motion>
    </div>
  );
}

const Thought = ({ text }: { text: string }): ReactNode => (
  <div className="thought">
    <Prose text={text} />
  </div>
);

/** Thoughts and steps with no words between them: one line that says what they were, and all of them on a click. */
export function Run({ items }: { items: Quiet[] }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  // What is under way is told by the line at the end, or by the question.
  const over = items.flatMap((i) => (i.kind === "steps" ? i.steps.filter((s) => s.state !== "running") : []));
  const thoughts = items.filter((i) => i.kind === "thought");
  if (!over.length && !thoughts.length) return null;
  // One step needs no line above it that says there was one.
  if (over.length === 1 && !thoughts.length) return <StepRow step={over[0]!} />;
  const took = thoughts.reduce((sum, i) => sum + i.took, 0);
  const thought = took >= 1000 ? `${t("思考")} ${duration(took, lang)}` : thoughts.length && !over.length ? t("思考") : "";
  return (
    <div className="run">
      <button type="button" className="step" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Swap name={over.length ? iconOf(over.at(-1)!.tool) : "idea"} size={15} />
        <span className="cut">{[thought, tally(over, lang)].filter(Boolean).join(" · ")}</span>
        <Icon name="next" size={14} />
      </button>
      <Motion on={open} kind="grow">
        <div className="hang">
          {items.map((i) =>
            i.kind === "thought" ? (
              <Thought key={i.id} text={i.text} />
            ) : (
              i.steps.filter((s) => s.state !== "running").map((s) => <StepRow key={s.id} step={s} />)
            ),
          )}
        </div>
      </Motion>
    </div>
  );
}
