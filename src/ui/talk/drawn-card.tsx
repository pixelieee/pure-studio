// What a turn drew on the board, at its end: its pages in small, and the way there.
import { type ReactNode, useEffect } from "react";
import { useWords } from "../context.ts";
import { PaneIcon } from "../pane/pane-icons.tsx";
import { loadBoard, openBoard } from "../state/board.ts";
import { atHand, usePart } from "../state/state.ts";
import { pagesOf } from "../words.ts";
import type { Item } from "./thread.ts";

/** Pages that are shown. */
const SHOWN = 3;

/** The names of the pages that were designed or changed; null when nothing was drawn. */
export function drawnIn(items: readonly Item[]): string[] | null {
  const all = items.flatMap((i) => (i.kind === "steps" ? i.steps.flatMap((s) => (s.drawn && s.state === "done" ? [s.drawn] : [])) : []));
  const drew = all.filter((d) => d.does !== "look");
  return drew.length ? [...new Set(drew.flatMap((d) => d.pages))] : null;
}

export function DrawnCard({ names }: { names: string[] }): ReactNode {
  const { t, lang } = useWords();
  const task = usePart(atHand);
  useEffect(() => void (task && loadBoard(task)), [task]);
  // As they are now: one that was drawn over since is shown as it became, and one that was removed is not.
  const pages = (task?.board?.now ?? []).flatMap((s) => (s.kind === "page" && names.includes(s.text) ? [s] : []));
  return (
    <section className="drew" aria-label={t("白板")}>
      <div className="sum">
        <PaneIcon name="board" />
        <span>{t("白板")}</span>
        {pages.length > 0 && <span className="how-many">{pagesOf(pages.length, lang)}</span>}
        <span className="fill" />
        <button type="button" className="plain" onClick={() => openBoard(names)}>
          {t("打开")}
        </button>
      </div>
      {pages.length > 0 && (
        <div className="small-pages">
          {pages.slice(0, SHOWN).map((s) => (
            <button key={s.id} type="button" onClick={() => openBoard([s.text])}>
              {/* As on the board: no scripts, no network, no pointer. */}
              <svg viewBox={`0 0 ${s.w} ${s.h}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
                <foreignObject width={s.w} height={s.h}>
                  <iframe key={s.html} title={s.text} sandbox="" srcDoc={s.html} tabIndex={-1} />
                </foreignObject>
              </svg>
              <span className="cut">{s.text}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
