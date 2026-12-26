// The card that asks whether the agent may do something: what it is, whole, and yes, yes for good, or no with a reason.
import { type KeyboardEvent as KeyDown, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { FileName } from "../pane/file-name.tsx";
import { exact, exactLine } from "../parts/exact.ts";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Lines } from "../review/lines.tsx";
import { approve } from "../state/messages.ts";
import type { Task } from "../state/state.ts";
import { from, message, SETTLE_MS } from "./card.ts";
import type { Ask } from "./thread.ts";

/** The server and the tool in the name of a tool that an MCP server brings. */
const mcp = (tool: string): RegExpExecArray | null => /^mcp__(.+?)__(.+)$/.exec(tool);

/** A rule for several programs names each of them, some many times over. */
const each = (rule: string): string => [...new Set(rule.split(", "))].filter(Boolean).join(", ");

/** A command of several, or with a redirection: its rule is the whole text. The rule of a plain one also covers more arguments, so it is shown. */
const CHAINED = /[|&;<>()$`\n]/;

export function Approval({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "approve" }> }): ReactNode {
  const { t, lang } = useWords();
  const card = useRef<HTMLElement>(null);
  const [born] = useState(() => performance.now());
  const [no, setNo] = useState(false);
  // A line of a file with Windows line ends keeps its \r, which is no secret.
  const change = useMemo(
    () => ask.change.map((r) => (r.kind === "gap" ? r : { ...r, text: exactLine(r.text.replace(/\r$/, "")) })),
    [ask.change],
  );
  const [, server, tool] = mcp(ask.tool)?.map(exactLine) ?? [];
  const title = server
    ? lang === "zh"
      ? `允许 ${server} 使用 ${tool} 吗？`
      : `Let ${server} use ${tool}?`
    : t(ask.tool === "shell" ? "允许运行这条命令吗？" : ask.permission === "write" ? "允许修改这个文件吗？" : "允许使用这个工具吗？");
  const done = (...what: [allow: boolean, more?: { always?: true; reason?: string }]) => {
    if (card.current?.contains(document.activeElement)) message()?.focus();
    approve(task.id, ask, ...what);
  };
  // An edit's "always" covers all edits, not a rule one could read.
  const always =
    ask.permission === "write"
      ? { name: t("本任务内始终允许修改文件") }
      : ask.always === ask.what && CHAINED.test(ask.what)
        ? { name: t("本任务内始终允许这条命令") }
        : { name: t("本任务内始终允许"), note: exactLine(each(ask.always)) };
  // The keys go to the card, unless something is being written.
  useEffect(() => {
    const at = document.activeElement;
    if (at === document.body || (at === message() && !message()?.value)) card.current?.querySelector<HTMLElement>(".once")?.focus();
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
    // The menu beside the button moves by its own keys.
    if ((e.target as HTMLElement).closest(".menu")) return;
    const rows = [...card.current!.querySelectorAll<HTMLElement>(".buttons > button, .buttons .split > button")];
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step) {
      e.preventDefault();
      rows.at((rows.indexOf(document.activeElement as HTMLElement) + step) % rows.length)?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      if (e.repeat || performance.now() - born < SETTLE_MS) e.preventDefault();
    } else if (e.key.length === 1) message()?.focus(); // the user writes a message: the key goes there
  };
  return (
    <section ref={card} className="ask" aria-label={t("待确认")} onKeyDown={keys}>
      <div className="title">
        <span className="badge">
          <Icon name={ask.tool === "shell" ? "term" : ask.permission === "write" ? "pen" : "ask"} />
        </span>
        <h2>{title}</h2>
        {from(ask.agent) && <span className="who">{exactLine(from(ask.agent))}</span>}
      </div>
      <div className="told scroll">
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
          !server && <pre className="what">{exact(ask.what || ask.tool)}</pre>
        )}
        {ask.rest.length > 0 && (
          <dl className="rest">
            {ask.rest.map(([name, value]) => (
              <div key={name}>
                <dt>{exactLine(name)}</dt>
                <dd>{exact(value)}</dd>
              </div>
            ))}
          </dl>
        )}
        {ask.reason && <p className="why">{exact(ask.reason)}</p>}
      </div>
      {no ? (
        <form
          className="buttons"
          onSubmit={(e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason")).trim();
            done(false, reason ? { reason } : {});
          }}
        >
          <input
            // biome-ignore lint/a11y/noAutofocus: the user has just asked for it
            autoFocus
            name="reason"
            autoComplete="off"
            aria-label={t("告诉 agent 应该怎么做（可选）")}
            placeholder={t("告诉 agent 应该怎么做（可选）")}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setNo(false);
            }}
          />
          <button type="submit" className="plain">
            {t("拒绝")}
          </button>
        </form>
      ) : (
        <div className="buttons">
          <button type="button" className="plain no" onClick={() => setNo(true)}>
            {t("拒绝")}
          </button>
          <span className="split">
            <button type="button" className="main once" title="Ctrl+Enter" onClick={() => done(true)}>
              {t("允许一次")}
            </button>
            {ask.always && (
              <Menu label={t("更多允许方式")} className="main more">
                {(close) => (
                  <Entry
                    {...always}
                    on={false}
                    pick={() => {
                      close();
                      done(true, { always: true });
                    }}
                  />
                )}
              </Menu>
            )}
          </span>
        </div>
      )}
    </section>
  );
}
