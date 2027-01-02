// The card with the agent's questions: one at a time, each with its choices and a line for an answer of one's own.
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Icon, IconButton } from "../../parts/icons.tsx";
import type { Task } from "../../state/state.ts";
import { answer } from "../../state/tasks/messages.ts";
import type { Ask } from "../thread.ts";
import { from, message, SETTLE_MS, unoccupied } from "./card.ts";

/** What was chosen for one question, and what was written for it. */
interface Reply {
  picked: string[];
  own: string;
}

const said = ({ picked, own }: Reply): string[] => (own.trim() ? [...picked, own.trim()] : picked);

export function Questions({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "question" }> }): ReactNode {
  const { t } = useWords();
  const card = useRef<HTMLElement>(null);
  const [born] = useState(() => performance.now());
  const [at, setAt] = useState(0);
  const [replies, setReplies] = useState<Reply[]>(() => ask.questions.map(() => ({ picked: [], own: "" })));
  const q = ask.questions[at]!;
  const reply = replies[at]!;
  const many = !!q.multiSelect;
  const last = at === ask.questions.length - 1;
  useEffect(() => {
    if (at > 0 || unoccupied()) card.current?.querySelector<HTMLElement>(".option")?.focus({ preventScroll: true });
  }, [at]);
  const send = (answers: string[][] | null) => {
    if (card.current?.contains(document.activeElement)) message()?.focus();
    answer(task.id, ask, answers);
  };
  const go = (all: Reply[]) => {
    if (!last) return setAt(at + 1);
    // One that was passed over with the arrows still has no answer.
    const open = all.findIndex((r) => !said(r).length);
    if (open < 0) send(all.map(said));
    else setAt(open);
  };
  const put = (r: Reply): Reply[] => {
    const all = replies.with(at, r);
    setReplies(all);
    return all;
  };
  const pick = (label: string) => {
    if (many) {
      const picked = reply.picked.includes(label) ? reply.picked.filter((x) => x !== label) : [...reply.picked, label];
      return void put({ ...reply, picked });
    }
    // One of them is the whole answer: there is nothing left to press.
    go(put({ picked: [label], own: "" }));
  };
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const early = e.repeat || performance.now() - born < SETTLE_MS;
    const rows = [...card.current!.querySelectorAll<HTMLElement>(".option, .own input")];
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step) {
      e.preventDefault();
      return rows.at((rows.indexOf(document.activeElement as HTMLElement) + step) % rows.length)?.focus();
    }
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === "Enter" || e.key === " ") {
      if (early) e.preventDefault();
    } else if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      if (early) return;
      const option = q.options[Number(e.key) - 1];
      if (option) pick(option.label);
      else if (Number(e.key) === q.options.length + 1) rows.at(-1)?.focus();
    } else if (e.key.length === 1) message()?.focus(); // the user writes a message: the key goes there
  };
  return (
    <section ref={card} className="ask" aria-label={t("待确认")} onKeyDown={keys}>
      <div className="asking">
        <h2>{q.question}</h2>
        {many && <span className="who">{t("可多选")}</span>}
        {from(ask.agent) && <span className="who">{from(ask.agent)}</span>}
        {ask.questions.length > 1 && (
          <span className="pages">
            <IconButton name="back" label={t("上一题")} off={!at} onClick={() => setAt(at - 1)} />
            <span>
              {at + 1} / {ask.questions.length}
            </span>
            <IconButton name="next" label={t("下一题")} off={last} onClick={() => setAt(at + 1)} />
          </span>
        )}
      </div>
      <form
        key={at}
        className="choosing"
        onSubmit={(e) => {
          e.preventDefault();
          if (said(reply).length) go(replies);
        }}
      >
        <div className="choices scroll">
          {q.options.map((o, i) => {
            const on = reply.picked.includes(o.label);
            return (
              <button key={o.label} type="button" className="option" aria-pressed={on} onClick={() => pick(o.label)}>
                <span className="nth">{i + 1}</span>
                <span className="choice">
                  {o.label}
                  {o.description && <small>{o.description}</small>}
                </span>
                <Icon name={many || on ? "ok" : "next"} />
              </button>
            );
          })}
        </div>
        <div className="buttons own">
          <input
            aria-label={t("用自己的话回答")}
            placeholder={t("用自己的话回答")}
            autoComplete="off"
            value={reply.own}
            onChange={(e) => put({ picked: many ? reply.picked : [], own: e.target.value })}
          />
          {(!many || !said(reply).length) && !reply.own.trim() ? (
            <button type="button" className="plain" title={t("由 agent 决定")} onClick={() => send(null)}>
              {t("跳过")}
            </button>
          ) : (
            <button type="submit" className="main">
              {t(last ? "回答" : "下一题")}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
