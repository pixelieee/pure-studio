// The part of a page that was clicked on: a line around it, and what can be done with it.
import { type KeyboardEvent, type ReactNode, useMemo, useState } from "react";
import { useWords } from "../context.ts";
import { state as now } from "../state/state.ts";
import { quote } from "../state/tasks/messages.ts";
import { toMessage } from "../state/view.ts";
import { REMARK, Remark } from "../talk/notes/comment-box.tsx";
import { changedPart, elementOf, isWritten, outer, type Page, type Part, quoteOf, spoken, wordsOf } from "./pick.ts";
import { pieceOf } from "./picture.ts";
import { inWindow, type View } from "./view.ts";

/** Room for what stands above or below it, in px. */
const BAR = 40;

interface Room {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where a part is, in px of the board's window. */
export function placeOf(page: Page, e: Element, v: View): Room {
  const r = e.getBoundingClientRect();
  const { x, y } = inWindow(v, { x: page.x + r.x, y: page.y + r.y });
  return { left: x, top: y, width: r.width * v.scale, height: r.height * v.scale };
}

export function ThePart({
  page,
  part,
  drawn,
  held,
  view,
  pick,
  change,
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
  leave: () => void;
}): ReactNode {
  const { t } = useWords();
  const [does, setDoes] = useState<"" | "remark" | "words">("");
  const e = elementOf(drawn, part.path);
  const written = useMemo(() => !held || (!!e && isWritten(part, e)), [held, part, e]);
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
