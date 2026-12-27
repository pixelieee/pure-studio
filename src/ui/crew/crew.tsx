// The workers of a task: what it is all for and how far it is, the drawing of who works for whom, and one list, of the
// workers or of what passed between them. Nothing here moves unless somebody works.
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { comeBack, useKept } from "../pane/kept.ts";
import { IconButton } from "../parts/icons.tsx";
import { wordsOf } from "../review/notes.ts";
import type { Task } from "../state/state.ts";
import { openWorker } from "../state/view.ts";
import { Far } from "./far.tsx";
import { partsOf } from "./gist.ts";
import { Graph } from "./graph.tsx";
import { Member } from "./members.tsx";
import { Said } from "./passed.tsx";
import { Replay } from "./replay.tsx";
import { at, busy } from "./swarm.ts";

/** From this width on the drawing says what everyone does, and the messages stand beside it: a list would say it again. */
const ROOMY = 860;

/** `place`: the name under which it is kept how far the lists were scrolled. */
export function Crew({ task, picked, place }: { task: Task; picked: string; place: string }): ReactNode {
  const { t, lang } = useWords();
  const { swarm } = task;
  const [list, setList] = useKept<"members" | "passed">(`list ${task.id}`, "members");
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
  const all = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [roomy, setRoomy] = useState(false);
  useLayoutEffect(() => {
    const look = () => {
      setWidth(Math.floor(box.current!.clientWidth));
      setRoomy(all.current!.clientWidth >= ROOMY);
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    watch.observe(all.current!);
    return () => watch.disconnect();
  }, []);
  const listed = roomy ? "passed" : list;
  const people = useRef<HTMLOListElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the other list is another element, with a place of its own
  useLayoutEffect(() => comeBack(people.current!, place), [place, listed]);
  const told = swarm.messages.filter((m) => m.task);
  // The part of the work each instruction gives, by its message.
  // biome-ignore lint/correctness/useExhaustiveDependencies: instructions are only added, until a new swarm begins
  const parts = useMemo(
    () => new Map(partsOf(told.map((m) => m.text)).map((part, i) => [told[i]!.id, part])),
    [told.length, swarm.workers[0]?.began],
  );
  const names = [...swarm.workers.map((w) => w.name), ...Object.values(swarm.coming)];
  const places = new Map(names.map((n, i) => [n, i]));
  const pick = useCallback((name: string) => openWorker(task.id, name), [task.id]);
  const go = (i: number | null) => {
    if (i !== null) setList("passed");
    else setSince(swarm.messages.at(-1)?.id ?? 0);
    setThen(i);
  };
  const goal = wordsOf(swarm.goal);
  return (
    <div className={roomy ? "crew roomy" : "crew"} ref={all}>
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
              <Far workers={swarm.workers} />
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
              cards={roomy}
            />
          )}
        </div>
      </div>
      <div className="lists">
        {!roomy && (
          <button type="button" aria-pressed={listed === "members"} onClick={() => setList("members")}>
            {t("成员")} <span>{shown.workers.length}</span>
          </button>
        )}
        <button type="button" aria-pressed={listed === "passed"} onClick={() => setList("passed")}>
          {lang === "zh" ? "消息" : "Messages"} <span>{shown.messages.length}</span>
        </button>
      </div>
      <ol key={listed} ref={people} className={`people ${listed} scroll`}>
        {listed === "members"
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
              />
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
