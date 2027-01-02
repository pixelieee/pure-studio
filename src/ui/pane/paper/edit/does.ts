// What can be done to a document that is edited: by the bar below it, by keys, and by signs that are typed as in a Markdown file.
import {
  chainCommands,
  createParagraphNear,
  exitCode,
  lift,
  liftEmptyBlock,
  newlineInCode,
  setBlockType,
  splitBlock,
  toggleMark,
  wrapIn,
} from "prosemirror-commands";
import { InputRule, inputRules, textblockTypeInputRule, wrappingInputRule } from "prosemirror-inputrules";
import type { MarkType, Node, NodeType, ResolvedPos } from "prosemirror-model";
import { liftListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { type Command, type EditorState, Selection, TextSelection } from "prosemirror-state";
import { addRowAfter, isInTable, selectedRect, TableMap } from "prosemirror-tables";
import { schema } from "./schema.ts";

const nodes = schema.nodes as Record<string, NodeType>;
const marks = schema.marks as Record<string, MarkType>;

export type Look = "strong" | "em" | "del" | "code";
export type Listed = "bullets" | "numbers" | "ticks";
export type Made = "p" | "h1" | "h2" | "h3" | "quote" | "code" | "table" | "rule";

/** How it is where the cursor stands. `link`: where that leads, null beside one. */
export interface Here {
  looks: readonly Look[];
  list: Listed | null;
  made: Made | null;
  link: string | null;
  /** Whether there are words that could become a link. */
  words: boolean;
}

const around = (at: ResolvedPos, fits: (n: Node) => boolean): { node: Node; pos: number } | null => {
  for (let d = at.depth; d > 0; d--) if (fits(at.node(d))) return { node: at.node(d), pos: at.before(d) };
  return null;
};
const isList = (n: Node): boolean => n.type === nodes.bullet_list || n.type === nodes.ordered_list;

function listAt(state: EditorState): { kind: Listed; list: { node: Node; pos: number }; item: { node: Node; pos: number } } | null {
  const list = around(state.selection.$from, isList);
  const item = around(state.selection.$from, (n) => n.type === nodes.list_item);
  if (!list || !item) return null;
  const kind = list.node.type === nodes.ordered_list ? "numbers" : item.node.attrs.done === null ? "bullets" : "ticks";
  return { kind, list, item };
}

/** The whole link that the cursor stands in. */
function linkAt(state: EditorState): { from: number; to: number; href: string } | null {
  const { $from } = state.selection;
  const { parent } = $from;
  const sides = [parent.childAfter($from.parentOffset), parent.childBefore($from.parentOffset)];
  const at = sides.find((c) => c.node && marks.link!.isInSet(c.node.marks));
  if (!at?.node) return null;
  const mark = marks.link!.isInSet(at.node.marks)!;
  const on = (i: number) => i >= 0 && i < parent.childCount && mark.isInSet(parent.child(i).marks);
  let [first, last] = [at.index, at.index];
  while (on(first - 1)) first--;
  while (on(last + 1)) last++;
  const end = last + 1 < parent.childCount ? $from.posAtIndex(last + 1) : $from.end();
  return { from: $from.posAtIndex(first), to: end, href: mark.attrs.href };
}

export function hereIn(state: EditorState): Here {
  const { $from, from, to, empty } = state.selection;
  const has = (m: MarkType) => (empty ? !!m.isInSet(state.storedMarks ?? $from.marks()) : state.doc.rangeHasMark(from, to, m));
  const { parent } = $from;
  return {
    looks: (["strong", "em", "del", "code"] as const).filter((l) => has(marks[l]!)),
    list: listAt(state)?.kind ?? null,
    made:
      parent.type === nodes.heading
        ? parent.attrs.level <= 3
          ? (`h${parent.attrs.level}` as Made)
          : null
        : parent.type === nodes.code_block
          ? "code"
          : isInTable(state)
            ? "table"
            : around($from, (n) => n.type === nodes.blockquote)
              ? "quote"
              : "p",
    link: linkAt(state)?.href ?? null,
    words: !empty && parent.inlineContent && $from.sameParent(state.selection.$to) && parent.type !== nodes.code_block,
  };
}

export const look = (l: Look): Command => toggleMark(marks[l]!);

/** Links the chosen words, or changes the link one stands in; without an address it is a link no more. */
export const linkTo =
  (href: string): Command =>
  (state, dispatch) => {
    const was = linkAt(state);
    const [from, to] = was ? [was.from, was.to] : [state.selection.from, state.selection.to];
    if (from === to) return false;
    const tr = state.tr.removeMark(from, to, marks.link!);
    if (href) tr.addMark(from, to, marks.link!.create({ href }));
    dispatch?.(tr);
    return true;
  };

/** Makes a list of this kind, or one of this kind out of another; what is one already becomes plain text. */
export const list =
  (kind: Listed): Command =>
  (state, dispatch, view) => {
    const type = kind === "numbers" ? nodes.ordered_list! : nodes.bullet_list!;
    const done = kind === "ticks" ? false : null;
    const now = listAt(state);
    if (now?.kind === kind) return liftListItem(nodes.list_item!)(state, dispatch, view);
    const tick = (tr: EditorState["tr"], pos: number, n: Node) =>
      n.forEach((item, offset) => {
        const as = done === null ? null : (item.attrs.done ?? false);
        if (item.attrs.done !== as) tr.setNodeMarkup(pos + 1 + offset, null, { ...item.attrs, done: as });
      });
    if (now) {
      const { node, pos } = now.list;
      const tr = state.tr;
      if (node.type !== type) tr.setNodeMarkup(pos, type, { loose: node.attrs.loose });
      tick(tr, pos, node);
      dispatch?.(tr);
      return true;
    }
    return wrapInList(type)(state, (tr) => {
      const made = around(tr.selection.$from, isList);
      if (made) tick(tr, made.pos, made.node);
      dispatch?.(tr);
    });
  };

/** Puts a block after the one where the cursor is, or in its place when nothing is written there. */
const put =
  (node: () => Node, into: boolean): Command =>
  (state, dispatch) => {
    const { $from } = state.selection;
    const at = $from.depth ? $from.before(1) : $from.pos;
    const block = state.doc.nodeAt(at);
    if (!block) return false;
    const empty = block.type === nodes.paragraph && !block.content.size;
    const tr = state.tr;
    const from = empty ? at : at + block.nodeSize;
    const made = node();
    if (empty) tr.replaceWith(at, at + block.nodeSize, made);
    else tr.insert(from, made);
    const after = from + made.nodeSize;
    if (!into && after >= tr.doc.content.size) tr.insert(after, nodes.paragraph!.create());
    tr.setSelection(Selection.near(tr.doc.resolve(into ? from + 1 : after)));
    dispatch?.(tr.scrollIntoView());
    return true;
  };

const emptyTable = (): Node => {
  const row = (kind: string) =>
    nodes.table_row!.create(
      null,
      [0, 1, 2].map(() => nodes[kind]!.create()),
    );
  return nodes.table!.create(null, [row("table_header"), row("table_cell"), row("table_cell")]);
};

export const make = (kind: Made): Command => {
  switch (kind) {
    case "p":
      // Out of a quotation too.
      return (state, dispatch, view) =>
        setBlockType(nodes.paragraph!)(state, dispatch, view) ||
        (!!around(state.selection.$from, (n) => n.type === nodes.blockquote) && lift(state, dispatch));
    case "h1":
    case "h2":
    case "h3":
      return setBlockType(nodes.heading!, { level: Number(kind[1]) });
    case "code":
      return setBlockType(nodes.code_block!);
    case "quote":
      return wrapIn(nodes.blockquote!);
    case "table":
      return put(emptyTable, true);
    case "rule":
      return put(() => nodes.rule!.create(), false);
  }
};

const inCode = (state: EditorState): boolean => !!state.selection.$from.parent.type.spec.code;

/** The same column of the next row; after the last one there comes a new one. */
const nextRow: Command = (state, dispatch, view) => {
  if (!isInTable(state)) return false;
  const go = (s: EditorState) => {
    const { map, tableStart, left, bottom, table } = selectedRect(s);
    if (bottom >= map.height) return false;
    const cell = tableStart + TableMap.get(table).positionAt(bottom, left, table);
    dispatch?.(s.tr.setSelection(TextSelection.near(s.doc.resolve(cell + 1))).scrollIntoView());
    return true;
  };
  if (go(state) || !view) return true;
  addRowAfter(state, view.dispatch);
  return go(view.state);
};

const nextItem: Command = (state, dispatch, view) => {
  const item = around(state.selection.$from, (n) => n.type === nodes.list_item)?.node;
  // What comes after a ticked one is still to be done.
  return (
    !!item && splitListItem(nodes.list_item!, item.attrs.done === null ? undefined : { ...item.attrs, done: false })(state, dispatch, view)
  );
};

export const enter: Command = chainCommands(newlineInCode, nextRow, nextItem, createParagraphNear, liftEmptyBlock, splitBlock);

/** A new line in the same paragraph. */
export const line: Command = (state, dispatch, view) => {
  if (inCode(state)) return exitCode(state, dispatch, view);
  if (isInTable(state)) return true;
  dispatch?.(state.tr.replaceSelectionWith(nodes.br!.create()).scrollIntoView());
  return true;
};

/** `**words**` becomes what it means once its last sign is typed. */
const wrapped = (sign: RegExp, kind: Look): InputRule =>
  new InputRule(sign, (state, match, start, end) => {
    const words = match[1]!;
    const from = start + match[0].indexOf(words);
    // The very last sign is not in the text yet.
    const tr = state.tr.delete(from + words.length, end).delete(start, from);
    return tr.addMark(start, start + words.length, marks[kind]!.create()).removeStoredMark(marks[kind]!);
  });

export const signs = inputRules({
  rules: [
    textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading!, (m) => ({ level: m[1]!.length })),
    textblockTypeInputRule(/^```([\w+-]*)\s$/, nodes.code_block!, (m) => ({ lang: m[1] })),
    wrappingInputRule(/^\s*([-+*])\s$/, nodes.bullet_list!),
    wrappingInputRule(
      /^(\d+)\.\s$/,
      nodes.ordered_list!,
      (m) => ({ start: Number(m[1]) }),
      (m, before) => before.childCount + before.attrs.start === Number(m[1]),
    ),
    wrappingInputRule(/^\s*>\s$/, nodes.blockquote!),
    new InputRule(/^\[([ x]?)\]\s$/, (state, match, start, end) => {
      const item = around(state.selection.$from, (n) => n.type === nodes.list_item);
      if (!item || item.node.attrs.done !== null) return null;
      return state.tr.delete(start, end).setNodeMarkup(item.pos, null, { ...item.node.attrs, done: match[1] === "x" });
    }),
    new InputRule(/^---$/, (state, _, start) => {
      const { $from } = state.selection;
      if ($from.depth !== 1 || $from.parent.type !== nodes.paragraph) return null;
      const tr = state.tr.replaceWith(start - 1, $from.after(), [nodes.rule!.create(), nodes.paragraph!.create()]);
      return tr.setSelection(Selection.near(tr.doc.resolve(start + 1)));
    }),
    wrapped(/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, "strong"),
    wrapped(/(?<!\*)\*([^*\s](?:[^*]*[^*\s])?)\*$/, "em"),
    wrapped(/~~([^~\s](?:[^~]*[^~\s])?)~~$/, "del"),
    wrapped(/`([^`]+)`$/, "code"),
  ],
});
