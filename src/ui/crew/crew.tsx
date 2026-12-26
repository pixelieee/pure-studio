// The workers of a task: the picture of who works for whom, what passed between them, and one worker close up.
// Nothing here moves unless somebody works.
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Icon, IconButton, Spinner } from "../parts/icons.tsx";
import type { Task } from "../state/state.ts";
import { openCrew, stopWorker, tellWorker } from "../state/view.ts";
import { Prose } from "../talk/prose.tsx";
import { verbOf } from "../talk/verbs.ts";
import { at, busy, CARD, type Message, plan, type Swarm, type Worker, type WorkerState } from "./swarm.ts";
import { clock, doing, Mark } from "./worker.tsx";

const ORDER: WorkerState[] = ["stopped", "done", "working", "waiting", "failed"];

function Graph({ shown, picked, pick }: { shown: Pick<Swarm, "workers" | "messages">; picked: string; pick: (name: string) => void }) {
  const { t, lang } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    setWidth(box.current!.clientWidth);
    const look = new ResizeObserver(([e]) => setWidth(Math.floor(e!.contentRect.width)));
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  const { workers, messages } = shown;
  const last = messages.at(-1);
  // What passed before this view opened is not news.
  const [old] = useState(last?.id ?? 0);
  const p = plan(workers.length, Math.max(width, 160));
  const over = workers.filter((w) => w.state === "done").length;
  const to = last ? workers.findIndex((w) => w.name === last.worker) : -1;
  return (
    <div ref={box} className="graph" style={{ height: p.height }}>
      {width > 0 && (
        <>
          <svg aria-hidden="true" width={width} height={p.height}>
            {/* Wires share an aisle: those that matter are drawn over the rest. */}
            {workers
              .map((w, i) => ({ ...w, d: p.wires[i]! }))
              .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))
              .map((w) => (
                <path key={w.name} d={w.d} className={`is-${w.state}`} />
              ))}
          </svg>
          {last && last.id !== old && to >= 0 && !last.mine && (
            <span key={last.id} className={`bead ${last.way}`} style={{ offsetPath: `path("${p.wires[to]}")` }} />
          )}
          <button
            type="button"
            className="hand lead"
            aria-pressed={!picked}
            style={{ left: p.lead.x, top: p.lead.y, width: p.lead.w, height: CARD }}
            onClick={() => pick("")}
          >
            <Mark of={-1} size={32} />
            <span>
              <b className="cut">{t("主 agent")}</b>
              <small className="cut">{lang === "zh" ? `${workers.length} 个里完成 ${over} 个` : `${over} of ${workers.length} done`}</small>
            </span>
          </button>
          {workers.map((w, i) => (
            <button
              key={w.name}
              type="button"
              className={`hand is-${w.state}`}
              aria-pressed={picked === w.name}
              title={`${w.name}\n${doing(w, t, lang)}`}
              style={{ left: p.cards[i]!.x, top: p.cards[i]!.y, width: p.cards[i]!.w, height: CARD }}
              onClick={() => pick(picked === w.name ? "" : w.name)}
            >
              <Mark of={i} size={32} busy={w.state === "working"} />
              <span>
                <b className="cut">{w.name}</b>
                <small className="cut">{doing(w, t, lang)}</small>
              </span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}

/** `from`: the place of the worker who said it, -1 for the main agent and the user. */
function Said({ m, began, from }: { m: Message; began: number; from: number }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const lead = t(m.mine ? "你" : "主 agent");
  return (
    <li>
      <Mark of={from} size={28} />
      <div className="who">
        <b>{m.way === "to" ? lead : m.worker}</b>
        <span>→ {m.way === "to" ? m.worker : lead}</span>
        <time>{clock(m.time - began)}</time>
      </div>
      <div className={open ? "words" : "words short"}>
        <Prose text={m.text} />
      </div>
      {m.text.length > 180 && (
        <button type="button" className="more" onClick={() => setOpen(!open)}>
          {t(open ? "收起" : "展开")}
        </button>
      )}
    </li>
  );
}

/**
 * One worker: how it stands and the steps it took. With `task`, the user can step in: stop it, or send it a message.
 */
function Close({ worker, place, task, close }: { worker: Worker; place: number; task?: string | undefined; close: () => void }): ReactNode {
  const { t, lang } = useWords();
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
    <section className={`near is-${worker.state}`} aria-label={worker.name}>
      <div className="title">
        <Mark of={place} size={26} busy={worker.state === "working"} />
        <b className="cut">{worker.name}</b>
        {worker.role && worker.role !== worker.name.replace(/#\d+$/, "") && <span className="role">{worker.role}</span>}
        <span className="fill" />
        {task && busy(worker) && (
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
        <IconButton name="x" size={14} label={t("查看全部")} onClick={close} />
      </div>
      {told("stop")}
      <p>{doing(worker, t, lang)}</p>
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
          <button type="button" className="send" aria-label={t("发送")} title={t("发送")} disabled={!text.trim() || !!asked} onClick={send}>
            <Icon name="up" size={14} />
          </button>
        </div>
      )}
      {told("tell")}
    </section>
  );
}

/** Goes through what happened, once nobody works any more. */
function Replay({ swarm, frame, go }: { swarm: Swarm; frame: number; go: (i: number) => void }): ReactNode {
  const { t } = useWords();
  const [playing, setPlaying] = useState(false);
  const last = swarm.frames.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (frame >= last) return setPlaying(false);
    const timer = setTimeout(() => go(frame + 1), 650);
    return () => clearTimeout(timer);
  }, [playing, frame, last, go]);
  const began = swarm.frames[0]!.time;
  return (
    <div className="replay">
      <IconButton
        name={playing ? "pause" : "play"}
        size={15}
        label={t(playing ? "暂停" : "回放")}
        onClick={() => {
          if (!playing && frame >= last) go(0);
          setPlaying(!playing);
        }}
      />
      <input
        type="range"
        aria-label={t("回放")}
        min={0}
        max={last}
        value={frame}
        style={{ "--at": `${(frame / last) * 100}%` } as CSSProperties}
        onChange={(e) => {
          setPlaying(false);
          go(Number(e.target.value));
        }}
      />
      <time>{clock(swarm.frames[frame]!.time - began)}</time>
    </div>
  );
}

export function Crew({ task, picked }: { task: Task; picked: string }): ReactNode {
  const { t } = useWords();
  const { swarm } = task;
  /** The moment looked back at; null is now. */
  const [then, setThen] = useState<number | null>(null);
  const live = swarm.workers.some(busy);
  const last = swarm.frames.length - 1;
  const frame = live || then === null || then >= last ? last : then;
  const shown = frame === last ? swarm : at(swarm, swarm.frames[frame]!);
  const worker = shown.workers.find((w) => w.name === picked);
  const messages = worker ? shown.messages.filter((m) => m.worker === picked) : shown.messages;
  const began = swarm.frames[0]?.time ?? 0;
  return (
    <>
      <div className="map">
        <Graph shown={shown} picked={worker ? picked : ""} pick={(name) => openCrew(task.id, name)} />
        {!live && last > 1 && <Replay swarm={swarm} frame={frame} go={setThen} />}
      </div>
      <div className="files scroll">
        {worker && (
          <Close
            key={worker.name}
            worker={worker}
            place={swarm.workers.findIndex((w) => w.name === picked)}
            task={task.state?.swarm && frame === last ? task.id : undefined}
            close={() => openCrew(task.id)}
          />
        )}
        {messages.length > 0 && (
          <>
            <h2>{t("消息记录")}</h2>
            <ol className="passed">
              {messages.toReversed().map((m) => (
                <Said key={m.id} m={m} began={began} from={m.way === "to" ? -1 : swarm.workers.findIndex((w) => w.name === m.worker)} />
              ))}
            </ol>
          </>
        )}
      </div>
    </>
  );
}
