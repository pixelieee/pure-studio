// What a turn drew on the board, at its end: its pages in small, and the way there.
import { type ReactNode, useEffect } from "react";
import type { Shape } from "../../../shared/board.ts";
import { useFresh } from "../../board/data/data.ts";
import { useFirstLook } from "../../board/first-look.ts";
import { useWords } from "../../context.ts";
import { PaneIcon } from "../../pane/pane-icons.tsx";
import { Icon } from "../../parts/icons.tsx";
import { loadBoard, openBoard } from "../../state/board.ts";
import { atHand, usePart } from "../../state/state.ts";
import { pagesOf } from "../../words.ts";
import type { Item } from "../thread.ts";

/** Pages that are shown. */
const SHOWN = 3;

/** The names of the pages that were designed or changed; null when nothing was drawn. */
export function drawnIn(items: readonly Item[]): string[] | null {
  const all = items.flatMap((i) => (i.kind === "steps" ? i.steps.flatMap((s) => (s.drawn && s.state === "done" ? [s.drawn] : [])) : []));
  const drew = all.filter((d) => d.does !== "look" && d.does !== "answer");
  return drew.length ? [...new Set(drew.flatMap((d) => d.pages))] : null;
}

/** As on the board: no scripts, no network, no pointer. */
function Small({ page }: { page: Extract<Shape, { kind: "page" }> }): ReactNode {
  const look = useFirstLook(page);
  return <iframe key={look} title={page.text} sandbox="" srcDoc={look} tabIndex={-1} />;
}

export function DrawnCard({ names }: { names: string[] }): ReactNode {
  const { t, lang } = useWords();
  const task = usePart(atHand);
  useEffect(() => void (task && loadBoard(task)), [task]);
  // As they are now: one that was drawn over since is shown as it became, and one that was removed is not.
  const pages = (task?.board?.now ?? []).flatMap((s) => (s.kind === "page" && names.includes(s.text) ? [s] : []));
  useFresh(pages, 0);
  const [one] = pages;
  return (
    <section className="drew" aria-label={t("白板")}>
      {pages.slice(0, SHOWN).map((s) => (
        <button key={s.id} type="button" className="small-page" title={s.text} aria-label={s.text} onClick={() => openBoard([s.text])}>
          <svg viewBox={`0 0 ${s.w} ${s.h}`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
            <foreignObject width={s.w} height={s.h}>
              <Small page={s} />
            </foreignObject>
          </svg>
        </button>
      ))}
      <button type="button" className="to-board" onClick={() => openBoard(names)}>
        {!one && <PaneIcon name="board" />}
        <span>
          <span className="cut">{pages.length === 1 ? one!.text : t("白板")}</span>
          {one && <small>{pages.length === 1 ? t("白板") : pagesOf(pages.length, lang)}</small>}
        </span>
        <Icon name="next" size={14} />
      </button>
    </section>
  );
}
