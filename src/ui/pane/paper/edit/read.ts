// A Markdown text as a document that can be edited. Each block, item and row knows how it stands in the text, so that what nobody
// touches is written back as it was (write.ts): to write all of it anew would change a good part of the lines of any real file.
import type { MarkedToken, Token, Tokens } from "marked";
import type { Mark, Node } from "prosemirror-model";
import { tokensOf } from "../../../talk/prose/markdown.ts";
import { schema } from "./schema.ts";

/** How parts of a document stand in the text that it was read from. */
export interface Written {
  /** By the part itself: a part that was changed is another one. */
  of: WeakMap<Node, string>;
  /** The blocks of the document in their order. */
  blocks: readonly Node[];
  /** The lines that say where its links by name lead. */
  names: readonly string[];
}

const { nodes, marks } = schema;

const inline = (tokens: readonly Token[], with_: readonly Mark[] = []): Node[] =>
  tokens.flatMap((token): Node | Node[] => {
    const t = token as MarkedToken;
    const say = (text: string, as = with_) =>
      text.split("\n").flatMap((line, i) => [...(i ? [nodes.soft!.create(null, null, as)] : []), ...(line ? [schema.text(line, as)] : [])]);
    switch (t.type) {
      case "strong":
      case "em":
      case "del":
        return inline(t.tokens, marks[t.type]!.create().addToSet(with_));
      case "codespan":
        // As it is written: the library makes a space of a new line.
        return say(/^(`+)( ?)([\s\S]*?)\2\1$/.exec(t.raw)?.[3] ?? t.text, [...with_, marks.code!.create()]);
      case "br":
        return nodes.br!.create({ raw: t.raw }, null, with_);
      case "link": {
        const link = marks.link!.create({ href: t.href, title: t.title ?? "", bare: !t.raw.startsWith("[") });
        // One by a name that stands elsewhere, and one of a picture, have no form here.
        if (link.attrs.bare || (/\)$/.test(t.raw) && t.tokens.every((i) => i.type !== "image")))
          return inline(t.tokens, link.addToSet(with_));
        return nodes.kept!.create({ raw: t.raw, text: t.text }, null, with_);
      }
      case "image":
        return nodes.kept!.create({ raw: t.raw, src: t.href, text: t.text }, null, with_);
      case "text":
        return t.tokens ? inline(t.tokens, with_) : say(t.text);
      case "escape":
        return say(t.text);
      case "checkbox":
        return []; // the item knows
      default:
        return say(t.raw);
    }
  });

/** A list whose items are not all of its text, as one that was moved in by hand, is written anew when it is changed. */
function items(t: Tokens.List, of: WeakMap<Node, string>): Node[] {
  const whole = t.items.map((i) => i.raw).join("") === t.raw;
  return t.items.map((i) => {
    const inside = blocks(i.tokens, of);
    // An item may begin with a list or with code; here each begins with words.
    if (inside[0]?.type !== nodes.paragraph) inside.unshift(nodes.paragraph!.create());
    const sign = /^ *(?:[-*+]|\d+[.)]) +/.exec(i.raw)?.[0] ?? "";
    const item = nodes.list_item!.create({ done: i.task ? !!i.checked : null, sign, room: /\n*$/.exec(i.raw)![0] }, inside);
    if (whole) of.set(item, i.raw);
    return item;
  });
}

function table(t: Tokens.Table, of: WeakMap<Node, string>): Node {
  const lines = t.raw.replace(/\n+$/, "").split("\n");
  const row = (cells: readonly Tokens.TableCell[], kind: "table_header" | "table_cell", line: string | undefined) => {
    const made = nodes.table_row!.create(
      null,
      cells.map((c) => nodes[kind]!.create(null, inline(c.tokens))),
    );
    if (line !== undefined) of.set(made, line);
    return made;
  };
  const rows = [row(t.header, "table_header", lines[0]), ...t.rows.map((r, i) => row(r, "table_cell", lines[i + 2]))];
  return nodes.table!.create({ line: lines[1] ?? "" }, rows);
}

/** `near`: nothing stands between it and the block before it. */
function block(token: Token, of: WeakMap<Node, string>, near: boolean): Node | null {
  const t = token as MarkedToken;
  switch (t.type) {
    case "space":
    case "checkbox":
      return null;
    case "heading":
      return nodes.heading!.create({ level: t.depth }, inline(t.tokens));
    case "hr":
      return nodes.rule!.create();
    case "blockquote": {
      const inside = blocks(t.tokens, of);
      return nodes.blockquote!.create(null, inside.length ? inside : nodes.paragraph!.create());
    }
    case "code":
      return nodes.code_block!.create(
        { lang: t.lang ?? "", fence: t.codeBlockStyle === "indented" ? "" : (/^ *(`{3,}|~{3,})/.exec(t.raw)?.[1] ?? "") },
        t.text ? schema.text(t.text) : null,
      );
    case "list":
      return nodes[t.ordered ? "ordered_list" : "bullet_list"]!.create(
        { loose: t.loose, near, ...(t.ordered && { start: t.start === "" ? 1 : t.start }) },
        items(t, of),
      );
    case "table":
      return table(t, of);
    case "def":
      return nodes.def!.create({ raw: t.raw.trimEnd() });
    default:
      return nodes.paragraph!.create(null, inline("tokens" in t && t.tokens ? t.tokens : [t]));
  }
}

/** With each block goes the empty room after it, so that all of them together are the text. */
function blocks(tokens: readonly Token[], of: WeakMap<Node, string>): Node[] {
  const made: Node[] = [];
  let before = "";
  for (const t of tokens) {
    const last = made.at(-1);
    const node = block(t, of, !!last && !of.get(last)!.endsWith("\n\n"));
    if (!node) {
      if (t.type !== "space") continue;
      if (last) of.set(last, of.get(last)! + t.raw);
      else before += t.raw;
      continue;
    }
    of.set(node, before + t.raw);
    before = "";
    made.push(node);
  }
  return made;
}

/** `text` has one sign for the end of a line. `of`: where how it stands goes, when it follows on another text. */
export function read(text: string, of = new WeakMap<Node, string>()): { doc: Node; written: Written } {
  const tokens = tokensOf(text);
  const all = blocks(tokens, of);
  const names = tokens.filter((t) => t.type === "def").map((t) => t.raw.trimEnd());
  const doc = nodes.doc!.create(null, all.length ? all : nodes.paragraph!.create());
  return { doc, written: { of, blocks: all, names } };
}
