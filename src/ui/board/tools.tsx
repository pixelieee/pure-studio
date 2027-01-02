// The bar at the bottom of the board: what the pointer does there, the steps back and forth, and how large it is drawn.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { PaneIcon, type PaneIconName } from "../pane/pane-icons.tsx";
import { Icon } from "../parts/icons.tsx";
import type { Word } from "../words.ts";

/** `use`: the pointer picks nothing. It moves the board, and a page that can be used is used. */
export type Tool = "use" | "select" | "box" | "text" | "arrow" | "pen" | "note" | "comment";
export const TOOLS: readonly [Tool, Word, key: string, PaneIconName | "hand"][] = [
  ["use", "浏览", "H", "hand"],
  ["select", "选择图形", "V", "cursor"],
  ["box", "方框", "R", "box"],
  ["arrow", "箭头", "A", "arrow"],
  ["text", "文字", "T", "text"],
  ["pen", "画笔", "P", "scribble"],
  ["note", "便签", "N", "note"],
  ["comment", "评论", "C", "comment"],
];

/** `back`, `again`: there is no such step without them. `children`: what else there is. */
export function Tools({
  tool,
  take,
  back,
  again,
  scale,
  fit,
  children,
}: {
  tool: Tool;
  take: (tool: Tool) => void;
  back: (() => void) | undefined;
  again: (() => void) | undefined;
  scale: number;
  fit: () => void;
  children: ReactNode;
}): ReactNode {
  const { t } = useWords();
  return (
    <div className="board-tools" role="toolbar" aria-label={t("白板工具")}>
      {TOOLS.map(([what, name, k, icon]) => (
        <button
          key={what}
          type="button"
          className="round"
          aria-label={t(name)}
          aria-pressed={tool === what}
          title={`${t(name)}  ${k}`}
          onClick={() => take(what)}
        >
          {icon === "hand" ? <Icon name="hand" size={16} /> : <PaneIcon name={icon} />}
        </button>
      ))}
      <span className="split" />
      <button
        type="button"
        className="round"
        data-step
        aria-label={t("撤销")}
        title={`${t("撤销")}  Ctrl+Z`}
        disabled={!back}
        onClick={back}
      >
        <PaneIcon name="back" />
      </button>
      <button
        type="button"
        className="round"
        data-step
        aria-label={t("重做")}
        title={`${t("重做")}  Ctrl+Y`}
        disabled={!again}
        onClick={again}
      >
        <PaneIcon name="forth" />
      </button>
      <button type="button" className="scale" title={t("适应窗口")} onClick={fit}>
        {Math.round(scale * 100)}%
      </button>
      {children}
    </div>
  );
}
