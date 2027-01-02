// What the speaker says to a page that is looked at by itself: a card beside it to write in.
import { type ReactNode, useRef } from "react";
import { MOST_NOTES } from "../../../shared/board.ts";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { draw } from "../../state/board.ts";
import type { Page } from "../pick.ts";

/** What is written without a longer pause than this, in ms, is one step back. */
const ONE = 1500;

export function Notes({ task, page, close, speak }: { task: string; page: Page; close: () => void; speak: () => void }): ReactNode {
  const { t } = useWords();
  const last = useRef(0);
  const write = (notes: string) => {
    const now = performance.now();
    const goes = now - last.current < ONE;
    last.current = now;
    draw(
      task,
      (is) =>
        is.map((s) => {
          if (s.id !== page.id || s.kind !== "page") return s;
          const { notes: _, ...rest } = s;
          return notes ? { ...rest, notes } : rest;
        }),
      goes,
    );
  };
  return (
    <section className="properties notes" aria-label={t("演讲备注")}>
      <div className="about-part">
        <span className="cut">{t("演讲备注")}</span>
        <IconButton name="x" size={14} label={`${t("关闭")}  Esc`} onClick={close} />
      </div>
      <textarea
        aria-label={t("演讲备注")}
        value={page.notes ?? ""}
        maxLength={MOST_NOTES}
        readOnly={!!page.locked}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && close()}
      />
      <button type="button" className="pick" title="Alt+F5" onClick={speak}>
        {t("演讲者视图")}
      </button>
    </section>
  );
}
