// The drawing: the main agent, its workers, and a wire to each. It stands still but for a message on its way.
import { type ReactNode, useMemo } from "react";
import { useWords } from "../context.ts";
import { Spinner } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { Took } from "./members.tsx";
import { CARD, NODE, place } from "./place.ts";
import type { Message, Worker } from "./swarm.ts";
import { doing, Sign } from "./worker.tsx";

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
 * `near`: the worker the pointer is on, here or in the list. `cards`: each worker also says what it does now.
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
  width,
  cards,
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
  width: number;
  cards: boolean;
}): ReactNode {
  const { t, lang } = useWords();
  const lead = t("主 agent");
  const key = names.join(" ");
  const p = useMemo(() => {
    const needs = key.split(" ").map((n) => BESIDE + SIGN + long(n));
    return place(needs, BESIDE + long(lead) + (thinks ? SIGN : 0), width, cards ? CARD : NODE);
  }, [key, lead, thinks, width, cards]);
  const box = ({ x, y, w }: { x: number; y: number; w: number }) => ({ left: x, top: y, width: w });
  return (
    <div className="graph" style={{ height: p.height }}>
      <svg aria-hidden="true" width={width} height={p.height}>
        {/* Together, so that where they share a way it is no darker. */}
        <g>
          {names.map((name, i) => (
            <path key={name} d={p.wires[i]} className={workers.some((w) => w.name === name) ? "" : "is-coming"} />
          ))}
        </g>
        {near && names.includes(near) && <path d={p.wires[names.indexOf(near)]} className="is-near" />}
        {names.map((name, i) => {
          const last = messages.findLast((m) => m.worker === name && !m.mine);
          return last && last.id > since && <path key={last.id} d={p.wires[i]} className="lit" />;
        })}
      </svg>
      {names.map((name, i) => {
        const last = messages.findLast((m) => m.worker === name && !m.mine);
        if (!last || last.id <= since) return null;
        return <span key={last.id} className={`bead ${last.way}`} style={{ offsetPath: `path("${p.wires[i]}")` }} />;
      })}
      <button type="button" className="node" aria-pressed={!picked} style={box(p.lead)} onClick={() => pick("")}>
        <Mark of={-1} size={18} />
        <span className="cut">{lead}</span>
        {thinks && <Spinner label={t("运行中")} />}
      </button>
      {names.map((name, i) => {
        const w = workers.find((x) => x.name === name);
        return (
          <button
            key={name}
            type="button"
            className={`node${cards ? " card-of" : ""}${w ? ` is-${w.state}` : " is-coming"}${near === name ? " is-near" : ""}`}
            aria-pressed={picked === name}
            disabled={!w}
            title={name}
            style={box(p.workers[i]!)}
            onPointerEnter={() => over(name)}
            onPointerLeave={() => over("")}
            onClick={() => pick(name)}
          >
            <Mark of={i} size={18} />
            <span className="cut">{name}</span>
            {cards && w && <Took worker={w} />}
            {w && <Sign key={w.state} state={w.state} />}
            {cards && w && <span className="now-at">{doing(w, t, lang)}</span>}
          </button>
        );
      })}
    </div>
  );
}
