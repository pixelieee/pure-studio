// The workers of a task: what it is all for and how far it is, the drawing of who does what, and what passed between
// them. Nothing here moves unless somebody works.
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { comeBack, useKept } from "../pane/kept.ts";
import { IconButton } from "../parts/icons.tsx";
import { wordsOf } from "../review/notes.ts";
import type { Task } from "../state/state.ts";
import { recall } from "../state/tasks.ts";
import { openWorker } from "../state/view.ts";
import { Far } from "./far.tsx";
import { partsOf } from "./gist.ts";
import { Graph } from "./graph.tsx";
import { Said } from "./passed.tsx";
import { Replay } from "./replay.tsx";
import { at, open } from "./swarm.ts";
import { useWidth } from "./width.ts";

/** From this width on the messages stand beside the drawing; else one of the two is seen. */
const ROOMY = 800;

/** `place`: the name under which it is kept how far the lists were scrolled. */
export function Crew({ task, picked, place }: { task: Task; picked: string; place: string }): ReactNode {
  const { t, lang } = useWords();
  const { swarm } = task;
  useEffect(() => void recall(task.id), [task.id]);
  const [chosen, choose] = useKept<"members" | "passed">(`list ${task.id}`, "members");
  /** The worker under the pointer. */
  const [near, setNear] = useState("");
  /** The moment looked back at; null is now. */
  const [then, setThen] = useState<number | null>(null);
  const live = swarm.workers.some(open);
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
  const all = useRef<HTMLDivElement>(null);
  const width = useWidth(all);
  const roomy = width >= ROOMY;
  const [drawn, listed] = [roomy || chosen === "members", roomy || chosen === "passed"];
  const map = useRef<HTMLDivElement>(null);
  const people = useRef<HTMLOListElement>(null);
  // One that was out of sight as the pane opened is not where it was left yet.
  useLayoutEffect(() => {
    if (drawn) comeBack(map.current!, place);
    if (listed) comeBack(people.current!, place);
  }, [place, drawn, listed]);
  const told = swarm.messages.filter((m) => m.task);
  // The part of the work each instruction gives, by its message and by its worker: as the main agent calls it, or found.
  // biome-ignore lint/correctness/useExhaustiveDependencies: instructions are only added, until a new swarm begins
  const [parts, given] = useMemo(() => {
    const titles = new Map(swarm.workers.map((w) => [w.name, w.title]));
    const found = partsOf(told.map((m) => m.text));
    const all = told.map((m, i) => titles.get(m.worker) || found[i]!);
    return [new Map(told.map((m, i) => [m.id, all[i]!])), new Map(told.map((m, i) => [m.worker, all[i]!]))];
  }, [told.length, swarm.workers[0]?.began]);
  const names = [...swarm.workers.map((w) => w.name), ...Object.values(swarm.coming)];
  const places = new Map(names.map((n, i) => [n, i]));
  const pick = useCallback((name: string) => openWorker(task.id, name), [task.id]);
  const go = (i: number | null) => {
    if (i !== null) choose("members");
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
      <div className="lists">
        {!roomy && (
          <button type="button" aria-pressed={drawn} onClick={() => choose("members")}>
            {t("成员")} <span>{shown.workers.length}</span>
          </button>
        )}
        <button type="button" aria-pressed={listed} onClick={() => choose("passed")}>
          {lang === "zh" ? "消息" : "Messages"} <span>{shown.messages.length}</span>
        </button>
      </div>
      <div ref={map} className="map scroll" hidden={!drawn}>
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
          parts={given}
          at={back ? swarm.frames[Math.min(then, last)]!.time : 0}
        />
      </div>
      <ol ref={people} className="people scroll" hidden={!listed}>
        {shown.messages.toReversed().map((m) => (
          <Said
            key={m.id}
            m={m}
            from={m.way === "to" ? -1 : places.get(m.worker)!}
            part={parts.get(m.id)}
            fresh={m.id > since}
            near={near === m.worker}
            over={setNear}
            width={listed ? width : 0}
          />
        ))}
      </ol>
    </div>
  );
}
