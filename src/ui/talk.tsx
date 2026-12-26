// The conversation: what was said, what the agent did (folded), and how each task ended.
import { memo, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "./context.ts";
import { Icon, type IconName, Spinner } from "./icons.tsx";
import { Motion } from "./motion.tsx";
import { CopyButton, Prose } from "./prose.tsx";
import { review } from "./store.ts";
import type { Item, Note, Step, Thread } from "./thread.ts";
import { duration, tally, type Word } from "./words.ts";

const VERBS: Record<string, [Word, IconName]> = {
  read: ["读取", "copy"],
  ls: ["读取", "folder"],
  edit: ["修改", "pen"],
  write: ["新建", "pen"],
  shell: ["运行", "term"],
  grep: ["查找", "next"],
  glob: ["查找", "next"],
};
export const verbOf = (tool: string): [Word, IconName] => VERBS[tool] ?? ["使用", "gear"];

const NOTES: Record<Note, Word> = {
  failed: "失败了",
  retry: "网络不稳，正在重试",
  interrupted: "已停止",
  limit: "到了上限，先停在这里",
  refused: "没有继续",
  ended: "pure 意外退出",
};

function StepRow({ step }: { step: Step }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const [verb, icon] = verbOf(step.tool);
  return (
    <div>
      <button type="button" className={`step ${step.state}`} onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name={icon} size={15} />
        <span>{t(verb)}</span>
        <span className="mono cut">{step.what || step.tool}</span>
        {step.state === "running" && <Spinner label={t("运行中")} />}
        {step.state === "failed" && <span className="bad">{t("失败了")}</span>}
      </button>
      <Motion on={open} kind="grow">
        <pre className="output">{step.output.trim() || t("没有输出")}</pre>
      </Motion>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }): ReactNode {
  const { lang } = useWords();
  const [open, setOpen] = useState(false);
  const over = steps.filter((s) => s.state !== "running");
  if (!over.length) return null; // the line at the end, or the question, tells what is under way
  return (
    <div>
      <button type="button" className="fold" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>{tally(over, lang)}</span>
        <Icon name="next" size={14} />
      </button>
      <Motion on={open} kind="grow">
        <div className="steps">
          {steps.map((s) => (
            <StepRow key={s.id} step={s} />
          ))}
        </div>
      </Motion>
    </div>
  );
}

const Row = memo(function Row({ item, reply, live }: { item: Item; reply: string; live: boolean }): ReactNode {
  const { t, lang } = useWords();
  switch (item.kind) {
    case "user":
      return <p className="mine">{item.text}</p>;
    case "text":
      return <Prose text={item.text} live={live} />;
    case "steps":
      return <Steps steps={item.steps} />;
    case "note":
      return (
        <p className={`note ${item.tone}`} role={item.tone === "bad" ? "alert" : undefined}>
          {t(NOTES[item.note])}
          {item.detail && <span>{item.detail}</span>}
        </p>
      );
    case "end":
      return (
        <div className="end">
          {item.took > 0 && <span>{duration(item.took, lang)}</span>}
          {item.edited && (
            <button type="button" className="link" onClick={() => void review()}>
              {t("查看改动")}
            </button>
          )}
          {reply && <CopyButton text={reply} />}
        </div>
      );
  }
});

/** One line while a task runs: what it does at this moment, and for how long the task has been going. */
function Now({ thread }: { thread: Thread }): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const end = thread.items.at(-1);
  const step = end?.kind === "steps" ? end.steps.findLast((s) => s.state === "running") : undefined;
  return (
    <div className="now">
      <span className="beat" aria-hidden="true" />
      <span>{t(step ? verbOf(step.tool)[0] : end?.kind === "text" ? "在写" : "在想")}</span>
      {step && <span className="mono cut">{step.what || step.tool}</span>}
      {thread.began > 0 && <span className="time">{duration(now - thread.began, lang)}</span>}
    </div>
  );
}

export const Talk = memo(function Talk({ thread }: { thread: Thread }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  // What was there when the task came to the front stands still; what arrives after that moves in.
  const [seen] = useState(thread.next);
  const { items, queued, running, asks } = thread;
  const end = items.at(-1);
  // Stay at the end while the reader is there; leave them alone when they scrolled up.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the conversation grows
  useLayoutEffect(() => {
    if (pinned.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [items, queued, asks]);
  const text = items.findLast((i) => i.kind === "text");
  return (
    <div
      className="talk scroll"
      ref={box}
      onScroll={(e) => {
        const b = e.currentTarget;
        pinned.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60;
      }}
    >
      <div className="column">
        {items.map((i) => (
          <div key={i.id} className={i.id < seen ? "item" : "item rise"}>
            <Row item={i} reply={i === end && text?.kind === "text" ? text.text : ""} live={running && i === end} />
          </div>
        ))}
        {running && !asks.length && <Now thread={thread} />}
        {(items.length ? queued : []).map((q, i) => (
          <p key={i} className="mine waiting">
            {q}
            <span>{t("排队中")}</span>
          </p>
        ))}
        {!items.length &&
          queued.map((q) => (
            <p key={q} className="mine">
              {q}
            </p>
          ))}
      </div>
    </div>
  );
});
