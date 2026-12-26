// The card for what only the user can decide. One at a time: the first that came.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "./context.ts";
import { Icon } from "./icons.tsx";
import { Motion } from "./motion.tsx";
import { answer, approve, type Task } from "./store.ts";
import type { Ask } from "./thread.ts";

const from = (agent: string) => (agent === "agent" ? "" : agent.replace(/^agent\//, ""));

function Approval({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "approve" }> }): ReactNode {
  const { t } = useWords();
  const title =
    ask.tool === "shell" ? "允许运行这条命令吗？" : ask.permission === "write" ? "允许修改这个文件吗？" : "允许使用这个工具吗？";
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.repeat) approve(task.id, ask, true);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [task.id, ask]);
  return (
    <section className="ask" aria-label={t("待确认")}>
      <div className="title">
        <span className="badge">
          <Icon name={ask.tool === "shell" ? "term" : ask.permission === "write" ? "pen" : "ask"} />
        </span>
        {t(title)}
        {from(ask.agent) && <span className="who">{from(ask.agent)}</span>}
      </div>
      <pre className="what">{ask.what || ask.tool}</pre>
      {ask.reason && <p className="why">{ask.reason}</p>}
      <div className="buttons">
        <button type="button" className="plain" onClick={() => approve(task.id, ask, false)}>
          {t("拒绝")}
        </button>
        <button type="button" className="main" title="Ctrl+Enter" onClick={() => approve(task.id, ask, true)}>
          {t("允许一次")}
        </button>
      </div>
    </section>
  );
}

function Questions({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "question" }> }): ReactNode {
  const { t } = useWords();
  const [picked, setPicked] = useState<string[][]>(() => ask.questions.map(() => []));
  const pick = (q: number, label: string, many: boolean) =>
    setPicked(picked.map((p, i) => (i !== q ? p : p.includes(label) ? p.filter((x) => x !== label) : many ? [...p, label] : [label])));
  return (
    <section className="ask" aria-label={t("待确认")}>
      {ask.questions.map((q, i) => (
        <fieldset key={q.question}>
          <legend className="title">
            {i === 0 && (
              <span className="badge">
                <Icon name="ask" />
              </span>
            )}
            {q.question}
            {q.multiSelect && <span className="who">{t("可以多选")}</span>}
          </legend>
          {q.options.map((o) => (
            <button
              key={o.label}
              type="button"
              className="option"
              aria-pressed={picked[i]!.includes(o.label)}
              onClick={() => pick(i, o.label, !!q.multiSelect)}
            >
              <span>
                {o.label}
                {o.description && <small>{o.description}</small>}
              </span>
              {picked[i]!.includes(o.label) && <Icon name="ok" />}
            </button>
          ))}
        </fieldset>
      ))}
      <div className="buttons">
        <button type="button" className="plain" onClick={() => answer(task.id, ask, null)}>
          {t("跳过，让它决定")}
        </button>
        <button type="button" className="main" disabled={picked.some((p) => !p.length)} onClick={() => answer(task.id, ask, picked)}>
          {t("回答")}
        </button>
      </div>
    </section>
  );
}

export function Asks({ task }: { task: Task }): ReactNode {
  const ask = task.thread.asks[0];
  return (
    <Motion on={!!ask} kind="grow">
      {ask?.kind === "approve" && <Approval key={ask.id} task={task} ask={ask} />}
      {ask?.kind === "question" && <Questions key={ask.id} task={task} ask={ask} />}
    </Motion>
  );
}
