// A command that the agent has in the background: what it is, how it stands, and what it prints, as it comes. In a tab of the pane,
// and below its step in the conversation.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CommandOutput } from "../../shared/bridge.ts";
import type { BackgroundCommand } from "../../shared/protocol.ts";
import { Code } from "../code/code.tsx";
import { useWords } from "../context.ts";
import { CopyButton } from "../parts/copy-button.tsx";
import { front, set, type Task, usePart } from "../state/state.ts";
import { callOf, stopCommand } from "../state/tasks/background-commands.ts";
import { shellOf } from "../talk/steps/output.ts";
import { duration } from "../words.ts";
import { useOnView } from "./on-view.ts";

/** So often it is looked at what it has printed, in ms. */
const EVERY = 1000;
/** Nearer to the end than this, in px, the reader goes along with it. */
const NEAR = 40;

/** A command of the task in front, by its name there. */
export const useCommand = (id: string | undefined): BackgroundCommand | undefined =>
  usePart((s) => (id ? front(s)?.commands?.find((c) => c.id === id) : undefined));

/** What it has printed: while it runs, again each second; null before the first answer. */
function useOutput(task: string, { id, endedAt }: BackgroundCommand): CommandOutput | null {
  const on = useOnView();
  const [output, setOutput] = useState<CommandOutput | null>(null);
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout>;
    let current = true;
    const look = async () => {
      const now = await window.studio.commandOutput(task, id).catch(() => ({ text: "", cut: false }));
      if (!current) return;
      setOutput((was) => (was?.text === now.text ? was : now));
      if (!endedAt) timer = setTimeout(look, EVERY);
    };
    void look();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [task, id, endedAt, on]);
  return output;
}

/** How it stands: that it runs, or how it ended; and for how long. */
export function Standing({ command }: { command: BackgroundCommand }): ReactNode {
  const { t, lang } = useWords();
  const { startedAt, endedAt, exitCode, stoppedBy } = command;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (endedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [endedAt]);
  const how = !endedAt
    ? t("后台运行中")
    : stoppedBy === "limit"
      ? t("超时停止")
      : typeof exitCode === "number" && !stoppedBy
        ? `${t("退出码")} ${exitCode}`
        : t("已停止");
  return <p className="how">{`${how} · ${duration(Math.max(0, (endedAt ?? now) - startedAt), lang)}`}</p>;
}

/** What it prints, its end in view as long as the reader stays there. */
export function Prints({ command }: { command: BackgroundCommand }): ReactNode {
  const { t, lang } = useWords();
  const task = usePart((s) => s.open) ?? "";
  const output = useOutput(task, command);
  const box = useRef<HTMLPreElement>(null);
  const along = useRef(true);
  const text = output?.text.replace(/^(?:[^\S\n]*\n)+/, "").trimEnd() ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: what has come is below
  useLayoutEffect(() => {
    if (along.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [text]);
  if (!output) return null;
  return (
    <div className="output bare prints">
      <pre
        ref={box}
        className={text ? "scroll" : "no-output"}
        onScroll={({ currentTarget: e }) => {
          along.current = e.scrollHeight - e.scrollTop - e.clientHeight < NEAR;
        }}
      >
        {output.cut && <span className="before">{lang === "zh" ? "仅显示最后一部分\n" : "Only the last part is shown\n"}</span>}
        {text || t(command.endedAt ? "没有输出" : "暂无输出")}
      </pre>
      {text && <CopyButton text={text} />}
    </div>
  );
}

/** The tab. One of a window before this one is not known any more. */
export function Command({ task, id }: { task: Task; id: string }): ReactNode {
  const { t } = useWords();
  const command = task.commands?.find((c) => c.id === id);
  if (!command) return <p className="none">{t("没有输出")}</p>;
  return (
    <div className="command">
      <div className="output slab">
        <Code className="typed" text={command.command} lang={shellOf(command.command)} />
        <CopyButton text={command.command} />
      </div>
      <div className="stands">
        <Standing command={command} />
        {!command.endedAt && (
          <button
            type="button"
            className="halts"
            aria-label={`${t("停止")} ${callOf(command)}`}
            title={t("停止")}
            onClick={() => void stopCommand(task, id).catch((e: Error) => set({ trouble: e.message }))}
          >
            <i />
          </button>
        )}
      </div>
      <Prints command={command} />
    </div>
  );
}
