// The drawing: the main agent, its workers around it, or below it in the order of their work, and a wire to each from
// whom it has its work. A worker comes out of the main agent; what is said goes along the wires as a drop.
import { type CSSProperties, type ReactNode, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Drop, Lead } from "./drop.tsx";
import { order } from "./order.ts";
import { arc, DROP, fitted, LEAD, place } from "./place.ts";
import { type Message, open, type Worker } from "./swarm.ts";
import { useWidth } from "./width.ts";
import { doing, Took } from "./worker.tsx";

/**
 * `names`: everyone who has a place, also those who have not started, and `after` those that each builds on. `since`: messages up to this one are no news.
 * `near`: the worker the pointer is on, here or in a list. `parts`: what of the work each was given, by its name.
 * `at`: the moment looked back at; 0 is now. `tall`: the height it is made to fit into; 0 where it takes what it needs.
 */
export function Graph({
  names,
  after,
  workers,
  messages,
  since,
  thinks,
  near,
  over,
  picked,
  pick,
  parts,
  at,
  tall,
}: {
  names: readonly string[];
  after: readonly (readonly string[])[];
  workers: readonly Worker[];
  messages: readonly Message[];
  since: number;
  /** The main agent itself is at work, not only waiting for the others. */
  thinks: boolean;
  near: string;
  over: (name: string) => void;
  picked: string;
  pick: (name: string) => void;
  parts: ReadonlyMap<string, string>;
  at: number;
  tall: number;
}): ReactNode {
  const { t, lang } = useWords();
  const all = useRef<HTMLDivElement>(null);
  const width = useWidth(all);
  const shape = JSON.stringify(after.map((all) => all.map((a) => names.indexOf(a)).filter((i) => i >= 0)));
  const { p, scale } = useMemo(() => {
    const before = JSON.parse(shape) as number[][];
    const draw = (wide: number) => (before.some((a) => a.length) ? order(before, wide) : place(before.length, wide));
    return fitted(draw, width, tall);
  }, [shape, width, tall]);
  // They move for one that joins them. For another size they are at their places at once.
  const count = names.length;
  const [was, setWas] = useState({ count, width, tall, resized: true });
  if (was.count !== count || was.width !== width || was.tall !== tall) setWas({ count, width, tall, resized: was.count === count });
  if (!width) return <div ref={all} />;
  const stateOf = (i: number) => workers.find((x) => x.name === names[i])?.state;
  /** What is on its way. What a worker says goes on to those who build on it, else back to the main agent. */
  const sent = names.flatMap((name, i) => {
    const m = messages.findLast((x) => x.worker === name && !x.mine);
    if (!m || m.id <= since) return [];
    const into = p.wires.filter((w) => w.to === i);
    if (m.way === "to") return into.map((w) => ({ m, key: `${m.id} ${w.from}`, d: w.d }));
    if (p.wires.some((w) => w.from === i)) return [];
    const own = into.find((w) => w.from < 0);
    const side = Math.sign(p.lead.x - p.workers[i]!.x) || 1;
    return [{ m, key: `${m.id}`, d: own?.d ?? arc(p.lead, p.workers[i]!, LEAD.size, DROP.size, side * 0.22) }];
  });
  const heard = sent.reduce((most, { m }) => (m.way === "from" ? Math.max(most, m.id) : most), 0);
  const live = thinks || workers.some(open);
  return (
    <div ref={all} style={{ height: p.height * scale }}>
      <div
        className={`graph${was.resized && !at ? "" : " moves"}${p.many ? " many" : ""}`}
        style={
          {
            width: width / scale,
            height: p.height,
            scale,
            "--x": `${p.lead.x}px`,
            "--y": `${p.lead.y}px`,
            "--room": `${p.room}px`,
          } as CSSProperties
        }
      >
        <svg aria-hidden="true" width={width / scale} height={p.height}>
          <g>
            {p.wires.map((w) => {
              const waits = !stateOf(w.to) || stateOf(w.to) === "queued";
              // Looked back at, one who was not there yet is still within the main agent.
              const is = [
                at > 0 && !stateOf(w.to) ? "is-within" : waits && "is-coming",
                near && (names[w.from] === near || names[w.to] === near) && "is-near",
              ].filter(Boolean);
              return <path key={`${names[w.from]} ${names[w.to]}`} d={w.d} pathLength={waits ? undefined : 1} className={is.join(" ")} />;
            })}
          </g>
          {sent.map(({ key, d }) => (
            <path key={key} d={d} className="lit" />
          ))}
        </svg>
        {/* Before the agents, so that it passes behind their words. */}
        {sent.map(({ m, key, d }) => (
          <span key={key} className={`bead ${m.way}`} style={{ offsetPath: `path("${d}")` }} />
        ))}
        <button type="button" className="node" aria-pressed={!picked} style={{ translate: "var(--x) var(--y)" }} onClick={() => pick("")}>
          <Lead done={workers.filter((w) => w.state === "done").length} all={names.length} live={live} heard={heard} />
          <span className="cut">{t("主 agent")}</span>
        </button>
        {names.map((name, i) => {
          const w = workers.find((x) => x.name === name);
          const part = parts.get(name) || w?.title;
          const { x, y } = p.workers[i]!;
          return (
            <button
              key={name}
              type="button"
              className={`node card-of${w ? ` is-${w.state}` : at ? " is-coming is-within" : " is-coming"}${near === name ? " is-near" : ""}`}
              aria-pressed={picked === name}
              disabled={!w?.began}
              title={part ? `${name}\n${part}` : name}
              style={{ translate: w || !at ? `${x}px ${y}px` : "var(--x) var(--y)" }}
              onPointerEnter={() => over(name)}
              onPointerLeave={() => over("")}
              onClick={() => pick(name)}
            >
              <Drop worker={w} of={i} />
              <span className="cut">{name}</span>
              {w && <span className="now-at">{w.state === "done" ? <Took worker={w} at={at} /> : doing(w, t, lang, workers)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
