// The card for what only the user can decide. One at a time: the first that came.
import { type KeyboardEvent as KeyDown, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { exact, exactLine } from "../parts/exact.ts";
import { Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { Lines } from "../review/lines.tsx";
import { answer, approve } from "../state/messages.ts";
import type { Task } from "../state/state.ts";
import type { Ask } from "./thread.ts";

const from = (agent: string) => (agent === "agent" ? "" : agent.replace(/^agent\//, ""));

/** How long a card that has just come takes no key: one that was meant for the message box must not answer it. */
const SETTLE_MS = 600;

/** A command of several, or with a redirection: its rule is the whole text. The rule of a plain one also covers more arguments, so it is shown. */
const CHAINED = /[|&;<>()$`\n]/;

const message = () => document.querySelector<HTMLTextAreaElement>("#message");

function Approval({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "approve" }> }): ReactNode {
  const { t } = useWords();
  const card = useRef<HTMLElement>(null);
  const [born] = useState(() => performance.now());
  const [no, setNo] = useState(false);
  // A line of a file with Windows line ends keeps its \r, which is no secret.
  const change = useMemo(
    () => ask.change.map((r) => (r.kind === "gap" ? r : { ...r, text: exactLine(r.text.replace(/\r$/, "")) })),
    [ask.change],
  );
  const title =
    ask.tool === "shell" ? "允许运行这条命令吗？" : ask.permission === "write" ? "允许修改这个文件吗？" : "允许使用这个工具吗？";
  const done = (...what: [allow: boolean, more?: { always?: true; reason?: string }]) => {
    if (card.current?.contains(document.activeElement)) message()?.focus();
    approve(task.id, ask, ...what);
  };
  const ways = [
    { key: "once", text: t("允许一次"), run: () => done(true) },
    ...(ask.always
      ? [
          // An edit's "always" covers all edits, not a rule one could read.
          ask.permission === "write"
            ? { key: "always", text: t("本任务里都允许修改文件"), run: () => done(true, { always: true }) }
            : {
                key: "always",
                ...(ask.always === ask.what && CHAINED.test(ask.what)
                  ? { text: t("本任务里都允许这条命令") }
                  : { text: t("本任务里都允许"), rule: exactLine(ask.always) }),
                run: () => done(true, { always: true }),
              },
        ]
      : []),
    { key: "no", text: t("不允许"), run: () => setNo(true) },
  ];
  // The keys go to the card, unless something is being written.
  useEffect(() => {
    const at = document.activeElement;
    if (at === document.body || (at === message() && !message()?.value)) card.current?.querySelector<HTMLElement>(".way")?.focus();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.repeat) approve(task.id, ask, true);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [task.id, ask]);
  const keys = (e: KeyDown<HTMLElement>) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    const rows = [...card.current!.querySelectorAll<HTMLElement>(".way")];
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step) {
      e.preventDefault();
      rows.at((rows.indexOf(document.activeElement as HTMLElement) + step) % rows.length)?.focus();
    } else if (/^[1-9]$/.test(e.key) || e.key === "Enter" || e.key === " ") {
      if (e.repeat || performance.now() - born < SETTLE_MS) e.preventDefault();
      else if (e.key !== "Enter" && e.key !== " ") {
        e.preventDefault();
        ways[Number(e.key) - 1]?.run();
      }
    } else if (e.key.length === 1) message()?.focus(); // the user writes a message: the key goes there
  };
  return (
    <section ref={card} className="ask" aria-label={t("待确认")} onKeyDown={keys}>
      <div className="title">
        <span className="badge">
          <Icon name={ask.tool === "shell" ? "term" : ask.permission === "write" ? "pen" : "ask"} />
        </span>
        {t(title)}
        {from(ask.agent) && <span className="who">{exactLine(from(ask.agent))}</span>}
      </div>
      {change.length ? (
        <div className="change">
          <div className="file-row">
            <FileName path={ask.what} link />
          </div>
          <div className="lines scroll">
            <Lines rows={change} path={ask.what} />
          </div>
        </div>
      ) : (
        <pre className="what">{exact(ask.what || ask.tool)}</pre>
      )}
      {ask.reason && <p className="why">{exact(ask.reason)}</p>}
      <div className="ways">
        {ways.map(({ key, text, run, ...way }, i) =>
          key === "no" && no ? (
            <form
              key={key}
              className="way"
              onSubmit={(e) => {
                e.preventDefault();
                const reason = String(new FormData(e.currentTarget).get("reason")).trim();
                done(false, reason ? { reason } : {});
              }}
            >
              <kbd>{i + 1}</kbd>
              <input
                // biome-ignore lint/a11y/noAutofocus: the user has just asked for it
                autoFocus
                name="reason"
                autoComplete="off"
                aria-label={t("不允许，告诉它怎么做")}
                placeholder={t("不允许，告诉它怎么做")}
                onKeyDown={(e) => {
                  if (e.key !== "Escape") return;
                  e.stopPropagation();
                  setNo(false);
                }}
              />
              <button type="submit" className="plain">
                {t("不允许")}
              </button>
            </form>
          ) : (
            <button key={key} type="button" className={`way ${key}`} onClick={run}>
              <kbd>{i + 1}</kbd>
              <span>
                {text}
                {"rule" in way && <code>{way.rule}</code>}
              </span>
            </button>
          ),
        )}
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
