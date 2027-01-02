// What went between the main agent, the user and the workers, the latest on top: beside the drawing, where its dot is.
import { memo, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Mark } from "../parts/mark.tsx";
import { failureIn } from "../talk/after/failure-text.ts";
import { Prose } from "../talk/prose/prose.tsx";
import { clock } from "../words.ts";
import { opening } from "./gist.ts";
import type { Message } from "./swarm.ts";

/** `from`: the place of the worker who said it, -1 for the main agent and the user. `width`: of the list; the words wrap by it. */
export const Said = memo(function Said({
  m,
  from,
  part,
  fresh,
  near,
  over,
  width,
}: {
  m: Message;
  from: number;
  /** Of an instruction: what of it is the worker's own. */
  part: string | undefined;
  fresh: boolean;
  near: boolean;
  over: (name: string) => void;
  width: number;
}): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const words = useRef<HTMLDivElement>(null);
  const short = useMemo(() => (m.failed ? failureIn(m.text, t) : (part ?? opening(m.text))), [m.failed, part, m.text, t]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the width decides where the words wrap
  useLayoutEffect(() => {
    if (!open) setLong(words.current!.scrollHeight > words.current!.clientHeight + 2);
  }, [open, short, width]);
  const label = t(open ? "收起" : "展开");
  const lead = t(m.mine ? "你" : "主 agent");
  const to = m.way === "to";
  return (
    <li className={near ? "is-near" : ""} onPointerEnter={() => over(m.worker)} onPointerLeave={() => over("")}>
      <div className={fresh ? "grow" : ""}>
        <div className="message">
          <Mark of={from} size={22} />
          <div className="who">
            <b className={to ? "leads" : "cut"}>{to ? lead : m.worker}</b>
            <span className={to ? "cut" : "leads"}>→ {to ? m.worker : lead}</span>
            <time title={new Date(m.time).toLocaleTimeString()}>{clock(m.time, Date.now(), lang)}</time>
            {open || long || short !== m.text ? (
              <button type="button" className="more" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>
                <Icon name="down" size={14} />
              </button>
            ) : (
              <span className="more" />
            )}
          </div>
          <div ref={words} className={`words${open ? "" : long ? " capped long" : " capped"}${m.failed ? " bad" : ""}`}>
            <Prose text={open ? m.text : short} />
          </div>
        </div>
      </div>
    </li>
  );
});
