// What can be done with what is chosen on the board, in one table: the menu of a right click shows it, and its keys do the same
// while the board has the keyboard.
import { type ClipboardEvent, type RefObject, useRef } from "react";
import { type Board, NOTE, nextId, type Point, type Shape, toldOf, without } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import type { Action } from "../parts/context-menu.tsx";
import { draw, show } from "../state/board.ts";
import type { Task } from "../state/state.ts";
import type { T } from "../words.ts";
import { copied, grouped, grown, laid, loose, ungrouped, withCopies, withLock } from "./arrange.ts";
import { type Clip, copy, pasted } from "./clip.ts";
import { changedPart, elementOf, outer, type Part, spoken, writtenOf } from "./pick.ts";
import type { Presents } from "./present/present.tsx";
import { drawnIn } from "./shapes.tsx";
import { inRows, type View } from "./view.ts";

/** Longer words are put on a slip of paper, where their lines are broken. */
const LINE = 40;

interface Ground {
  t: T;
  task: Task;
  board: Board;
  choose: (ids: Iterable<string>) => void;
  pick: (part: Part | null) => void;
  /** A page with other HTML, and what is chosen in it then. */
  rewrite: (page: string, html: string, next: Part | null) => void;
  present: Presents;
  paste: () => void;
}

/** What the board gives: the same, what is chosen, and where it is looked at. */
export interface Around extends Omit<Ground, "t" | "choose" | "paste"> {
  box: RefObject<HTMLElement | null>;
  view: View;
  part: Part | null;
  chosen: ReadonlySet<string>;
  setChosen: (ids: ReadonlySet<string>) => void;
}

/** What can be done now, and what the board does with a paste. */
export function useDeeds(p: Around): {
  /** `at`: where the menu was opened; what is pasted from it goes there. */
  deeds: (part?: Part | null, ids?: ReadonlySet<string>, at?: Point) => Action[];
  onPaste: (e: ClipboardEvent<HTMLElement>) => void;
} {
  const { t } = useWords();
  const { task, board, box, view: v, part, chosen, pick, rewrite, present } = p;
  /** Where the paste that is on its way goes. */
  const way = useRef<{ part: Part | null; at: Point | undefined } | null>(null);
  const choose = (ids: Iterable<string>) => p.setChosen(new Set(ids));
  return {
    deeds: (one = part, ids = chosen, at) => {
      const paste = () => {
        way.current = { part: one, at };
        box.current?.focus();
        window.studio.paste();
      };
      const g: Ground = { t, task, board, choose, pick, rewrite, present, paste };
      return one ? partDeeds(g, one) : shapeDeeds(g, ids);
    },
    onPaste: (e) => {
      if ((e.target as Element).closest("textarea, input")) return;
      const to = way.current ?? { part, at: undefined };
      way.current = null;
      const clip = pasted(e.clipboardData.getData("text/plain"));
      if (!clip) return;
      if ("part" in clip) return to.part ? put(to.part, clip.part, rewrite) : undefined;
      const { clientWidth: w, clientHeight: h } = box.current!;
      const sight = { x: v.x, y: v.y, w: w / v.scale, h: h / v.scale };
      const made = withCopies(board, "shapes" in clip ? clip.shapes : [slip(board, clip.text)], { at: to.at, sight });
      draw(task.id, () => made.board);
      show(task.id, made.ids);
      pick(null);
      choose(made.ids);
    },
  };
}

/** The words of shapes, for other programs. */
const wordsOf = (clip: readonly Shape[]): string =>
  clip.flatMap((s) => ("text" in s && s.text.trim() ? [s.text.trim()] : [])).join("\n") || toldOf(clip);

const slip = (board: Board, text: string): Shape => {
  const kind = text.includes("\n") || text.length > LINE ? "note" : "text";
  // Out of sight of everything, so that it goes to the middle of what is seen.
  return { id: nextId(board, kind), kind, x: -1e5 + NOTE, y: -1e5, text };
};

/** HTML after a part of a page, and that is chosen then. */
function put(part: Part, html: string, rewrite: Ground["rewrite"]): void {
  const next = changedPart(part, (e) => e.insertAdjacentHTML("afterend", html));
  const path = [...part.path.slice(0, -1), part.path.at(-1)! + 1];
  rewrite(part.page, next, { ...part, html: next, path });
}

/** For a part of a page. What its script has made stands nowhere in the page, so it can only be copied. */
function partDeeds(g: Ground, part: Part): Action[] {
  const { t, board, pick, rewrite } = g;
  const drawn = drawnIn(part.page);
  const e = drawn && elementOf(drawn, part.path);
  if (!e) return [];
  const fixed = board.find((s) => s.id === part.page)?.locked ? t("已锁定") : writtenOf(part, e) !== "all" && t("由页面脚本生成");
  const take = () => copy({ part: e.outerHTML } satisfies Clip, spoken(e) || e.outerHTML);
  const around = outer(part);
  const remove = () =>
    rewrite(
      part.page,
      changedPart(part, (it) => it.remove()),
      null,
    );
  return [
    { name: t("剪切"), keys: "Ctrl+X", off: fixed, pick: () => (take(), remove()) },
    { name: t("复制"), keys: "Ctrl+C", pick: take },
    { name: t("粘贴"), keys: "Ctrl+V", off: fixed, pick: g.paste },
    { name: t("创建副本"), keys: "Ctrl+D", off: fixed, pick: () => put(part, e.outerHTML, rewrite) },
    null,
    ...(around ? [{ name: t("选中外层"), pick: () => pick(around) }, null] : []),
    { name: t("删除"), keys: "Delete", off: fixed, pick: remove },
  ];
}

/** For the shapes that are chosen; for the ground without any. */
function shapeDeeds(g: Ground, chosen: ReadonlySet<string>): Action[] {
  const { t, board, choose } = g;
  const { id } = g.task;
  const pasted = { name: t("粘贴"), keys: "Ctrl+V", pick: g.paste };
  const all = {
    name: t("全选"),
    keys: "Ctrl+A",
    off: !board.length && t("白板为空"),
    pick: () => choose(loose(board, new Set(board.map((s) => s.id)))),
  };
  const presented = (name: string, first: string | undefined) =>
    first
      ? [
          { name, keys: "F5", pick: () => g.present(first) },
          { name: t("演讲者视图"), keys: "Alt+F5", pick: () => g.present(first, true) },
          null,
        ]
      : [];
  const these = board.filter((s) => chosen.has(s.id));
  if (!these.length) return [...presented(t("放映"), inRows(board.filter((s) => s.kind === "page"))[0]?.id), pasted, all];
  const free = loose(board, chosen);
  const fixed = !free.size && t("已锁定");
  const take = () => {
    const clip = copied(board, chosen);
    copy({ shapes: clip }, wordsOf(clip));
  };
  const remove = () => {
    draw(id, (is) => without(is, free));
    choose([]);
  };
  const one = these.every((s) => s.group && s.group === these[0]!.group);
  return [
    ...presented(t("从此页放映"), these.length === 1 && these[0]!.kind === "page" ? these[0]!.id : undefined),
    { name: t("剪切"), keys: "Ctrl+X", off: fixed, pick: () => (take(), remove()) },
    { name: t("复制"), keys: "Ctrl+C", pick: take },
    pasted,
    {
      name: t("创建副本"),
      keys: "Ctrl+D",
      pick: () => {
        const made = withCopies(board, copied(board, chosen));
        draw(id, () => made.board);
        show(id, made.ids);
        choose(made.ids);
      },
    },
    null,
    one
      ? { name: t("取消编组"), keys: "Ctrl+G", off: fixed, pick: () => draw(id, (is) => ungrouped(is, free)) }
      : {
          name: t("编组"),
          keys: "Ctrl+G",
          off: fixed || (free.size < 2 && t("至少选中两个")),
          pick: () => {
            draw(id, (is) => grouped(is, free));
            choose(grown(board, free));
          },
        },
    {
      name: t(fixed ? "解除锁定" : "锁定"),
      keys: "Ctrl+Shift+L",
      pick: () => draw(id, (is) => withLock(is, chosen, !fixed)),
    },
    null,
    { name: t("置于顶层"), keys: "]", off: fixed, pick: () => draw(id, (is) => laid(is, free, "front")) },
    { name: t("置于底层"), keys: "[", off: fixed, pick: () => draw(id, (is) => laid(is, free, "back")) },
    null,
    { name: t("删除"), keys: "Delete", off: fixed, pick: remove },
  ];
}
