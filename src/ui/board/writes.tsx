// The field in which the text of a shape is written, where the text stands.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { type Board, INSET, LINE, linesOf, NOTE, roomOf, type Shape } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { measure } from "./shapes.tsx";
import { inWindow, NAMED, type View } from "./view.ts";

export function Writes({
  board,
  shape,
  view,
  done,
}: {
  board: Board;
  shape: Exclude<Shape, { kind: "pen" }>;
  view: View;
  done: (text: string) => void;
}): ReactNode {
  const { t } = useWords();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(shape.text);
  const over = useRef(false);
  useLayoutEffect(() => field.current!.select(), []);
  const end = () => {
    if (over.current) return;
    over.current = true;
    done(field.current!.value);
  };
  const room = roomOf(board, { ...shape, text } as Shape, measure)!;
  const arrow = shape.kind === "arrow";
  const page = shape.kind === "page";
  const free = shape.kind === "text" || arrow || page;
  const inner = shape.kind === "box" ? shape.w - 2 * INSET : NOTE - 2 * INSET;
  const lines = free ? text.split("\n") : linesOf(text, inner, measure);
  const w = free ? Math.max(24, ...lines.map((l) => measure(l) + 16)) : inner + 2;
  const h = lines.length * LINE;
  const corner =
    shape.kind === "text" || page
      ? { x: room.x, y: room.y }
      : shape.kind === "note"
        ? { x: room.x + INSET, y: room.y + INSET }
        : { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2 };
  const { x, y } = inWindow(view, corner);
  // The name of a page is as large at any zoom.
  const scale = page ? 1 : view.scale;
  return (
    <textarea
      ref={field}
      className={`writes in-${shape.kind}`}
      aria-label={t("文字")}
      value={text}
      rows={1}
      style={{ left: x, top: page ? y - NAMED : y, width: w, height: h, transform: `scale(${scale})` }}
      onChange={(e) => setText(arrow || page ? e.target.value.replace(/\n/g, " ") : e.target.value)}
      onBlur={end}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          e.stopPropagation();
          end();
        }
      }}
    />
  );
}
