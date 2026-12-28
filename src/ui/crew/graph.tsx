// The drawing: the main agent, a card for each worker with what it was given and what it does, and a wire to each
// from the main agent, or from those whose work it builds on. It
// stands still but for a message on its way.
import { type ReactNode, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Spinner } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { order } from "./order.ts";
import { place } from "./place.ts";
import type { Message, Worker } from "./swarm.ts";
import { useWidth } from "./width.ts";
import { doing, Sign, Took } from "./worker.tsx";

/** What stands in a node beside its name; its sign is the last. */
const BESIDE = 42;
const SIGN = 21;
let ruler: CanvasRenderingContext2D | null = null;

/** How wide a name is, in the type of the page at the size of a node. */
function long(name: string): number {
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = `450 13px ${getComputedStyle(document.body).fontFamily}`;
  return ruler.measureText(name).width;
}

/**
 * `names`: everyone who has a place, also those who have not started. `since`: messages up to this one are no news.
 * `near`: the worker the pointer is on, here or in a message. `parts`: what of the work each was given, by its name.
 * `at`: the moment looked back at; 0 is now.
 */
export function Graph({
  names,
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
}: {
  names: readonly string[];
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
}): ReactNode {
  const { t, lang } = useWords();
  const lead = t("主 agent");
  const all = useRef<HTMLDivElement>(null);
  const width = useWidth(all);
  const after = names.map((n) => (workers.find((w) => w.name === n)?.after ?? []).map((a) => names.indexOf(a)).filter((i) => i >= 0));
  const shape = JSON.stringify(after);
  const p = useMemo(() => {
    const before = JSON.parse(shape) as number[][];
    const room = BESIDE + long(lead) + (thinks ? SIGN : 0);
    return before.some((a) => a.length) ? order(before, room, width) : place(before.length, room, width);
  }, [shape, lead, thinks, width]);
  const box = ({ x, y, w }: { x: number; y: number; w: number }) => ({ left: x, top: y, width: w });
  // The cards move for one that joins them. For another width they are at their places at once: on the way they would
  // cross each other.
  const count = names.length;
  const [was, setWas] = useState({ count, width, resized: true });
  if (was.count !== count || was.width !== width) setWas({ count, width, resized: was.count === count });
  if (!width) return <div ref={all} />;
  // What is on its way: work comes from those before a worker, and what it says goes to the main agent unless others go on with it.
  const sent = names.flatMap((name, i) => {
    const m = messages.findLast((x) => x.worker === name && !x.mine);
    if (!m || m.id <= since) return [];
    return p.wires
      .filter((w) => w.to === i && (m.way === "to" || (w.from < 0 && !p.wires.some((x) => x.from === i))))
      .map((w) => ({ m, w }));
  });
  return (
    <div ref={all} className={was.resized ? "graph" : "graph moves"} style={{ height: p.height }}>
      <svg aria-hidden="true" width={width} height={p.height}>
        {/* Together, so that where they share a way it is no darker. */}
        <g>
          {p.wires.map((w) => (
            <path
              key={`${names[w.from]} ${names[w.to]}`}
              d={w.d}
              className={workers.some((x) => x.name === names[w.to] && x.state !== "queued") ? "" : "is-coming"}
            />
          ))}
        </g>
        {near &&
          p.wires
            .filter((w) => names[w.from] === near || names[w.to] === near)
            .map((w) => <path key={`${w.from} ${w.to}`} d={w.d} className="is-near" />)}
        {sent.map(({ m, w }) => (
          <path key={`${m.id} ${w.from}`} d={w.d} className="lit" />
        ))}
      </svg>
      {sent.map(({ m, w }) => (
        <span key={`${m.id} ${w.from}`} className={`bead ${m.way}`} style={{ offsetPath: `path("${w.d}")` }} />
      ))}
      <button type="button" className="node" aria-pressed={!picked} style={box(p.lead)} onClick={() => pick("")}>
        <Mark of={-1} size={18} />
        <span className="cut">{lead}</span>
        {thinks && <Spinner label={t("运行中")} />}
      </button>
      {names.map((name, i) => {
        const w = workers.find((x) => x.name === name);
        const part = parts.get(name) || w?.title;
        return (
          <button
            key={name}
            type="button"
            className={`node card-of${w ? ` is-${w.state}` : " is-coming"}${near === name ? " is-near" : ""}`}
            aria-pressed={picked === name}
            disabled={!w?.began}
            title={part ? `${name}\n${part}` : name}
            style={box(p.workers[i]!)}
            onPointerEnter={() => over(name)}
            onPointerLeave={() => over("")}
            onClick={() => pick(name)}
          >
            <Mark of={i} size={18} />
            <span className="cut">{name}</span>
            {w && <Took worker={w} at={at} />}
            {w && <Sign key={w.state} state={w.state} />}
            {w && part && <span className="part">{part}</span>}
            {w && <span className="now-at">{doing(w, t, lang, workers)}</span>}
          </button>
        );
      })}
    </div>
  );
}
