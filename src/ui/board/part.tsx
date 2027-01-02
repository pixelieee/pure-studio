// The part of a page that was clicked on: a line around it, and what can be done with it.
import { type KeyboardEvent, type ReactNode, useMemo, useState } from "react";
import { useWords } from "../context.ts";
import { useKept } from "../pane/kept.ts";
import { state as now } from "../state/state.ts";
import { quote } from "../state/tasks/messages.ts";
import { toMessage } from "../state/view.ts";
import { REMARK, Remark } from "../talk/notes/comment-box.tsx";
import { changedPart, elementOf, outer, type Page, type Part, placeOf, quoteOf, spoken, wordsOf, writtenOf } from "./pick.ts";
import { pieceOf } from "./picture.ts";
import { Properties } from "./properties/properties.tsx";
import type { View } from "./view.ts";

/** Room for what stands above or below it, in px. */
const BAR = 40;

export function ThePart({
  page,
  part,
  drawn,
  held,
  view,
  pick,
  change,
  restyle,
  leave,
}: {
  page: Page;
  part: Part;
  drawn: Document;
  /** It has run: what is seen is how it looks now, and may stand nowhere in its HTML. */
  held: boolean;
  view: View;
  pick: (part: Part) => void;
  /** The page has other HTML now. `part`: what is chosen in it. */
  change: (html: string, part: Part | null) => void;
  /** Gives its program other HTML that shows already. `goes`: as a part of the step before. */
  restyle: (html: string, goes: boolean) => void;
  leave: () => void;
}): ReactNode {
  const { t } = useWords();
  const [does, setDoes] = useState<"" | "remark" | "words">("");
  const [opens, setOpens] = useKept("properties of a part", false);
  const e = elementOf(drawn, part.path);
  const has = useMemo(() => (e ? writtenOf(part, e) : ""), [part, e]);
  const written = has === "all" && !page.locked;
  if (!e) return null;
  const room = placeOf(page, e, view);
  const words = wordsOf(e);
  const around = outer(part);
  const said = async (what: string) => {
    const { open } = now;
    const { x, y, width, height } = e.getBoundingClientRect();
    const seen = held ? { ...page, html: drawn.documentElement.outerHTML } : page;
    // A picture of the page begins at its top.
    const moved = held && drawn.querySelector("[data-held-at]");
    const picture = moved ? "" : await pieceOf(seen, { x, y, w: width, h: height }).catch(() => "");
    quote(open, { text: quoteOf(page, e), words: what, ...(picture && { picture }) });
    leave();
    toMessage();
  };
  const write = (key: KeyboardEvent<HTMLTextAreaElement>) => {
    if (key.nativeEvent.isComposing) return;
    if (key.key === "Escape") setDoes("");
    else if (key.key === "Enter" && !key.shiftKey) {
      const text = key.currentTarget.value;
      const html = changedPart(part, (it) => {
        it.textContent = text;
      });
      change(html, { ...part, html });
      setDoes("");
    } else return;
    key.preventDefault();
    key.stopPropagation();
  };
  // Above it, or below where there is no room, and never out of the window.
  const over = room.top - BAR;
  const beside = {
    left: `clamp(8px, ${room.left}px, 100% - 260px)`,
    top: `min(${over > 8 ? over : Math.max(8, room.top + room.height + 8)}px, 100% - 110px)`,
  };
  const below = {
    width: `min(${REMARK.width}px, 100% - 16px)`,
    left: `clamp(8px, ${room.left}px, 100% - ${REMARK.width + 8}px)`,
    top: `clamp(8px, ${room.top + room.height + 8}px, 100% - ${REMARK.height + 70}px)`,
  };
  return (
    <div className="the-part">
      <i style={room} />
      {does === "" && (
        <div className="part-acts" role="toolbar" aria-label={t("页面里的这一块")} style={beside}>
          <button type="button" onClick={() => setDoes("remark")}>
            {t("添加评论")}
          </button>
          {written && words !== null && (
            <button type="button" onClick={() => setDoes("words")}>
              {t("编辑文字")}
            </button>
          )}
          {!page.locked && (
            <button type="button" aria-pressed={opens} onClick={() => setOpens(!opens)}>
              {t("属性")}
            </button>
          )}
          {around && (
            <button type="button" onClick={() => pick(around)}>
              {t("选中外层")}
            </button>
          )}
          {written && (
            <button
              type="button"
              onClick={() =>
                change(
                  changedPart(part, (it) => it.remove()),
                  null,
                )
              }
            >
              {t("删除")}
            </button>
          )}
        </div>
      )}
      {opens && !page.locked && (
        <Properties
          {...{ page, part, drawn, held, view, restyle }}
          written={!!has}
          e={e as HTMLElement}
          room={room}
          close={() => setOpens(false)}
        />
      )}
      {does === "remark" && (
        <Remark about={spoken(e) || `<${e.localName}>`} style={below} done={(what) => void said(what)} leave={() => setDoes("")} />
      )}
      {does === "words" && (
        <textarea
          // biome-ignore lint/a11y/noAutofocus: the user has just asked for it
          autoFocus
          className="part-words"
          aria-label={t("编辑文字")}
          rows={Math.min(5, words!.split("\n").length)}
          defaultValue={words!.trim()}
          onFocus={(f) => f.target.select()}
          onBlur={() => setDoes("")}
          onKeyDown={write}
          style={{ ...below, width: `clamp(160px, ${room.width}px, 100% - 16px)` }}
        />
      )}
    </div>
  );
}
