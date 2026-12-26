// One worker close up, in the list under it.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Icon, Spinner } from "../parts/icons.tsx";
import { stopWorker, tellWorker } from "../state/view.ts";
import { verbOf } from "../talk/verbs.ts";
import { busy, type Worker } from "./swarm.ts";

/**
 * The steps of one worker, in the list under it. With `task`, the user can step in: stop it, or send it a message.
 */
export function Near({ worker, task }: { worker: Worker; task?: string | undefined }): ReactNode {
  const { t } = useWords();
  const [text, setText] = useState("");
  const [asked, setAsked] = useState<"" | "stop" | "tell">("");
  const [trouble, setTrouble] = useState({ at: "", why: "" });
  const step = async (at: "stop" | "tell", f: () => Promise<void>) => {
    if (asked) return;
    setAsked(at);
    setTrouble({ at: "", why: "" });
    try {
      await f();
    } catch (e) {
      setTrouble({ at, why: (e as Error).message });
    }
    setAsked("");
  };
  const send = () => {
    const words = text.trim();
    if (task && words)
      void step("tell", async () => {
        await tellWorker(task, worker.name, words);
        setText("");
      });
  };
  const told = (at: string) =>
    trouble.at === at && (
      <p className="bad" role="alert">
        {trouble.why}
      </p>
    );
  const end = useRef<HTMLDivElement>(null);
  const count = worker.steps.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a step was added
  useEffect(() => {
    const list = end.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [count]);
  return (
    <section className="close-up" aria-label={worker.name}>
      {count > 0 && (
        <div className="did scroll">
          {worker.steps.map((s) => (
            <div key={s.id}>
              <span>{t(verbOf(s.tool))}</span>
              <span className="mono cut" title={s.what}>
                {s.what || s.tool}
              </span>
              {s.state === "running" && busy(worker) && <Spinner label={t("运行中")} />}
              {s.state === "failed" && <span className="bad">{t("失败")}</span>}
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
      {/* What was typed stays when the worker ends first; the agent then says what to do. */}
      {task && (busy(worker) || text) && (
        <div className="tell">
          <input
            type="text"
            aria-label={t("发送消息")}
            title={t("发送消息")}
            value={text}
            readOnly={asked === "tell"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") send();
              // Not the shortcut, which stops the whole task.
              if (e.key === "Escape") e.currentTarget.blur();
              if (e.key === "Enter" || e.key === "Escape") e.preventDefault();
            }}
          />
          {busy(worker) && (
            <button
              type="button"
              className="round halt"
              aria-label={t("停止这个 agent")}
              title={t("停止这个 agent")}
              disabled={asked === "stop"}
              onClick={() => void step("stop", () => stopWorker(task, worker.name))}
            >
              <span className="square" />
            </button>
          )}
          <button type="button" className="send" aria-label={t("发送")} title={t("发送")} disabled={!text.trim() || !!asked} onClick={send}>
            <Icon name="up" size={14} />
          </button>
        </div>
      )}
      {told("tell")}
      {told("stop")}
    </section>
  );
}
