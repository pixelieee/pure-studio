// How full the context is: a small ring in the message box, and a card with the numbers for whoever points at it.
import { type FocusEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useWords } from "../context.ts";
import { Spinner } from "../parts/icons.tsx";
import { SureOfPacking } from "../parts/pack-sure.tsx";
import type { Task } from "../state/state.ts";
import { cached, fullness, short } from "./tokens.ts";

/** How long the pointer rests before the card opens, and how long it may be off both before it closes, in ms. */
const OPENS = 120;
const CLOSES = 180;
const R = 6;
const ROUND = 2 * Math.PI * R;

/** Nothing before the first answer, or while the size of the window is not known. `packs`: this pure can summarize. */
export function Usage({ task, packs }: { task: Task; packs: boolean }): ReactNode {
  const { t } = useWords();
  const id = useId();
  const anchor = `--u${id.replace(/\W/g, "")}`;
  const ring = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const full = fullness(task.state, task.packed);
  if (!full || !task.state) return null;
  const { stats } = task.state;
  const hit = cached(stats);
  /** What the task has used so far. */
  const all = [
    stats.input !== undefined && `${t("输入")} ${short(stats.input)}`,
    hit !== null && `${t("缓存")} ${hit}%`,
    stats.output !== undefined && `${t("输出")} ${short(stats.output)}`,
  ].filter(Boolean);
  const turn = (on: boolean, wait = 0) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => card.current?.togglePopover(on), wait);
  };
  /** Whoever goes on with the Tab key leaves the card behind. */
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    const to = e.relatedTarget;
    if (to && to !== ring.current && !card.current?.contains(to)) turn(false);
  };
  const both = {
    onBlur,
    onPointerEnter: () => turn(true, OPENS),
    onPointerLeave: () => turn(false, CLOSES),
  };
  const label = task.packing ? t("正在压缩对话") : `${t("上下文已用")} ${full.percent}%`;
  const level = full.percent >= 75 ? "high" : full.percent >= 50 ? "half" : "";
  return (
    <>
      <button
        ref={ring}
        type="button"
        className={`round usage ${level}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        style={{ anchorName: anchor }}
        onClick={() => turn(true)}
        {...both}
      >
        {task.packing ? (
          <Spinner />
        ) : (
          <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
            <circle cx="7.5" cy="7.5" r={R} />
            <circle cx="7.5" cy="7.5" r={R} strokeDasharray={`${(full.percent / 100) * ROUND} ${ROUND}`} />
          </svg>
        )}
      </button>
      {/* A hint: unlike a menu it leaves the menu open that the user has open. */}
      <div
        ref={card}
        popover="hint"
        role="dialog"
        aria-label={t("上下文")}
        className={`menu used ${level}`}
        style={{ positionAnchor: anchor }}
        onToggle={(e) => setOpen(e.newState === "open")}
        {...both}
      >
        <div className="figures">
          <p>
            {t("上下文")} <b>{full.percent}%</b>
            <span>
              {short(full.used)} / {short(full.window)}
            </span>
          </p>
          <div className="level-bar">
            <i style={{ width: `${Math.min(full.percent, 100)}%` }} />
          </div>
          {all.length > 0 && <small>{all.join(" · ")}</small>}
        </div>
        {packs && (
          <>
            <hr />
            <button type="button" className="entry" disabled={!!task.packing || task.thread.running} onClick={() => setAsked(true)}>
              {t(task.packing ? "正在压缩对话" : "压缩对话")}
            </button>
          </>
        )}
      </div>
      {asked && <SureOfPacking task={task.id} close={() => setAsked(false)} />}
    </>
  );
}
