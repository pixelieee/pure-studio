// The workers of a task: what it is all for and how far it is, the drawing of who works for whom, and one list, of the
// workers or of what passed between them. Nothing here moves unless somebody works.
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { IconButton } from "../parts/icons.tsx";
import { wordsOf } from "../review/notes.ts";
import type { Task } from "../state/state.ts";
import { openCrew } from "../state/view.ts";
import { duration } from "../words.ts";
import { partsOf } from "./gist.ts";
import { Graph } from "./graph.tsx";
import { Member } from "./members.tsx";
import { Near } from "./near.tsx";
import { useNow } from "./now.ts";
import { Said } from "./passed.tsx";
import { Replay } from "./replay.tsx";
import { at, busy, type Swarm, type Worker } from "./swarm.ts";

/** How far the work is, in one line. */
function Far({ workers, swarm }: { workers: readonly Worker[]; swarm: Swarm }): ReactNode {
  const { lang } = useWords();
  const live = workers.some(busy);
  const now = useNow(live);
  const count = (state: Worker["state"]) => workers.filter((w) => w.state === state).length;
  const [done, waiting, failed, stopped] = [count("done"), count("waiting"), count("failed"), count("stopped")];
  const took = (live ? now : Math.max(...workers.map((w) => w.ended))) - swarm.workers[0]!.began;
  return (
    <p className="far">
      <span>{lang === "zh" ? `已完成 ${done}/${workers.length}` : `${done} of ${workers.length} done`}</span>
      {waiting > 0 && (
        <span className="is-waiting">{lang === "zh" ? `${waiting} 个等待确认` : `${waiting} ${waiting === 1 ? "needs" : "need"} you`}</span>
      )}
      {failed > 0 && <span className="is-failed">{lang === "zh" ? `${failed} 个失败` : `${failed} failed`}</span>}
      {stopped > 0 && <span>{lang === "zh" ? `${stopped} 个已停止` : `${stopped} stopped`}</span>}
      <span>{(lang === "zh" ? (live ? "已用 " : "用时 ") : live ? "" : "Took ") + duration(took, lang)}</span>
    </p>
  );
}

export function Crew({ task, picked }: { task: Task; picked: string }): ReactNode {
  const { t, lang } = useWords();
  const { swarm } = task;
  const [list, setList] = useState<"members" | "passed">("members");
  /** The worker under the pointer. */
  const [near, setNear] = useState("");
  /** The moment looked back at; null is now. */
  const [then, setThen] = useState<number | null>(null);
  const live = swarm.workers.some(busy);
  const last = swarm.frames.length - 1;
  const back = !live && then !== null;
  const shown = back ? at(swarm, swarm.frames[Math.min(then, last)]!) : swarm;
  const latest = shown.messages.at(-1)?.id ?? 0;
  // What passed before this opened is no news, nor is what comes back when the replay jumps.
  const [since, setSince] = useState(latest);
  const [before, setBefore] = useState(latest);
  if (latest !== before) {
    setBefore(latest);
    if (latest < before || (!live && latest > before + 1)) setSince(latest);
  }
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const look = () => setWidth(Math.floor(box.current!.clientWidth));
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const told = swarm.messages.filter((m) => m.task);
  // The part of the work each instruction gives, by its message.
  // biome-ignore lint/correctness/useExhaustiveDependencies: instructions are only added, until a new swarm begins
  const parts = useMemo(
    () => new Map(partsOf(told.map((m) => m.text)).map((part, i) => [told[i]!.id, part])),
    [told.length, swarm.workers[0]?.began],
  );
  const names = [...swarm.workers.map((w) => w.name), ...Object.values(swarm.coming)];
  const places = new Map(names.map((n, i) => [n, i]));
  const pick = useCallback((name: string) => openCrew(task.id, name === picked ? "" : name), [task.id, picked]);
  const go = (i: number | null) => {
    if (i !== null) setList("passed");
    else setSince(swarm.messages.at(-1)?.id ?? 0);
    setThen(i);
  };
  const goal = wordsOf(swarm.goal);
  return (
    <div className="crew">
      <div className="aim">
        {goal && (
          <p className="goal" title={goal}>
            {goal}
          </p>
        )}
        <div className="stand">
          {back ? (
            <Replay swarm={swarm} frame={then} go={go} />
          ) : (
            <>
              <Far workers={swarm.workers} swarm={swarm} />
              {!live && last > 1 && <IconButton name="play" size={14} label={t("回放")} className="again" onClick={() => go(0)} />}
            </>
          )}
        </div>
      </div>
      <div className="map scroll">
        <div ref={box}>
          {width > 0 && (
            <Graph
              names={names}
              workers={shown.workers}
              messages={shown.messages}
              since={since}
              thinks={task.thread.running && !live}
              near={near}
              over={setNear}
              picked={picked}
              pick={pick}
              width={width}
            />
          )}
        </div>
      </div>
      <div className="lists">
        <button type="button" aria-pressed={list === "members"} onClick={() => setList("members")}>
          {t("成员")} <span>{shown.workers.length}</span>
        </button>
        <button type="button" aria-pressed={list === "passed"} onClick={() => setList("passed")}>
          {lang === "zh" ? "消息" : "Messages"} <span>{shown.messages.length}</span>
        </button>
      </div>
      <ol className="people scroll">
        {list === "members"
          ? shown.workers.map((w) => (
              <Member
                key={w.name}
                worker={w}
                place={places.get(w.name)!}
                part={parts.get(shown.messages.findLast((m) => m.task && m.worker === w.name)?.id ?? 0) ?? ""}
                near={near === w.name}
                over={setNear}
                on={picked === w.name}
                pick={pick}
              >
                {picked === w.name && <Near worker={w} task={task.state?.swarm && !back ? task.id : undefined} />}
              </Member>
            ))
          : shown.messages
              .toReversed()
              .map((m) => (
                <Said
                  key={m.id}
                  m={m}
                  from={m.way === "to" ? -1 : places.get(m.worker)!}
                  part={parts.get(m.id)}
                  fresh={m.id > since}
                  near={near === m.worker}
                  over={setNear}
                  width={width}
                />
              ))}
      </ol>
    </div>
  );
}
