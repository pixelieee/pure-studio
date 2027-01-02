// The whole conversation of one worker, in the place of the task's: what it was told, what it does, and a box that
// writes to it alone while it works.
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Ground } from "../pane/file-name.tsx";
import { Icon } from "../parts/icons.tsx";
import type { State, Task } from "../state/state.ts";
import { recall } from "../state/tasks/tasks.ts";
import { aim, openWorker, stopWorker, tellWorker } from "../state/tasks/workers.ts";
import { Asks } from "../talk/cards/card-queue.tsx";
import { Talk } from "../talk/talk.tsx";
import { busy } from "./swarm.ts";
import { talkOf } from "./talks.ts";

export function Visit({ state, task, name }: { state: State; task: Task; name: string }): ReactNode {
  const { talks = {}, swarm } = task;
  useEffect(() => void recall(task.id), [task.id]);
  const thread = useMemo(() => talkOf(talks, swarm, name), [talks, swarm, name]);
  if (!thread) return null;
  return (
    <>
      <Ground.Provider value={thread.copy}>
        <Talk
          name={`${task.id}/${name}`}
          thread={thread}
          unfold={!!state.boot?.settings.unfold}
          finds={state.within === `${task.id}/${name}` ? state.wanted : null}
        />
      </Ground.Provider>
      <div className="foot">
        <Asks task={task} worker={name} />
        <Tell task={task} name={name} enter={state.boot?.settings.enter ?? "send"} />
      </div>
    </>
  );
}

/** The box to one worker. A worker that is over takes no message, so then there is the way back instead. */
function Tell({ task, name, enter }: { task: Task; name: string; enter: "send" | "line" }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLTextAreaElement>(null);
  const [asked, setAsked] = useState(false);
  const [trouble, setTrouble] = useState("");
  const worker = task.swarm.workers.find((w) => w.name === name);
  // Only the workers of a swarm can be written to; a plain sub-agent can't.
  const works = !!worker && busy(worker) && !!task.state?.swarm;
  const text = task.aimed?.[name] ?? "";
  const stop = works && !text.trim();
  useEffect(() => box.current?.focus(), []);
  const act = async (f: () => Promise<void>) => {
    if (asked) return;
    setAsked(true);
    setTrouble("");
    await f().catch((e: Error) => setTrouble(e.message));
    setAsked(false);
  };
  const send = () => {
    if (works && text.trim()) void act(() => tellWorker(task.id, name, text.trim()));
  };
  // What was typed stays to be copied when the worker ends first.
  if (!works && !text)
    return (
      <>
        {worker?.state === "failed" && <p className="known">{t("已告诉主 agent")}</p>}
        <button type="button" className="leave" onClick={() => openWorker(task.id)}>
          <Icon name="left" size={14} />
          {t("回到任务")}
        </button>
      </>
    );
  return (
    <div className="say">
      <textarea
        ref={box}
        id="message"
        rows={1}
        aria-label={t("发送消息")}
        value={text}
        onChange={(e) => aim(task.id, name, e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.key !== "Enter" || e.shiftKey) return;
          const ctrl = e.ctrlKey || e.metaKey;
          if (ctrl !== (enter === "line") || (ctrl && !text.trim())) return;
          e.preventDefault();
          e.stopPropagation(); // what is written goes out; it does not answer a question too
          send();
        }}
      />
      <div className="bar">
        {(trouble || !works) && (
          <span className="trouble cut" role="alert" title={trouble}>
            {trouble || t("它已结束，无法接收消息")}
          </span>
        )}
        <span className="fill" />
        <button
          type="button"
          className="send"
          aria-label={t(stop ? "停止这个 agent" : "发送")}
          title={t(stop ? "停止这个 agent" : "发送")}
          disabled={asked || !works}
          onClick={() => (stop ? void act(() => stopWorker(task.id, name)) : send())}
        >
          {stop ? <span className="square" /> : <Icon name="up" />}
        </button>
      </div>
    </div>
  );
}
