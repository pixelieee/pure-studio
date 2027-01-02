// An edited document as Markdown. What was not touched comes out letter for letter as it stood in the file; only the block, the item
// or the row that was changed is written anew.
import type { Mark, Node } from "prosemirror-model";
import { read, type Written } from "./read.ts";
import { schema } from "./schema.ts";

const SIGNS: Readonly<Record<string, string>> = { strong: "**", em: "*", del: "~~" };
const NOTHING: Written = { of: new WeakMap(), blocks: [], names: [] };

/** Code between as many strokes as it needs. */
function codeOf(text: string): string {
  const most = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const strokes = "`".repeat(most + 1);
  const room = /^`|`$|^ .* $/.test(text) ? " " : "";
  return strokes + room + text + room + strokes;
}

const addressOf = (href: string): string => (/[\s()<>]/.test(href) ? `<${href.replace(/[<>]/g, encodeURIComponent)}>` : href);

/**
 * The words of a block with signs that could mean something, counted as they come. Their signs are marked as such that mean nothing,
 * but for those of the `free` words.
 */
interface Care {
  seen: number;
  free: ReadonlySet<number>;
}
const ANYWHERE = /[\\`*_~[\]<>|#&]/g;
/** What means something only at the beginning of a line. */
const AT_FIRST = /^(?:\d+(?=[.)])|(?=[+=-]))/;

const marked = (text: string, care: Care, first: boolean): string =>
  text.replace(/\S+/g, (word, at: number) => {
    const all = word.replace(ANYWHERE, "\\$&");
    const safe = first && !text.slice(0, at).trim() ? all.replace(AT_FIRST, "$&\\") : all;
    return safe === word || care.free.has(care.seen++) ? word : safe;
  });

/** Without `care` every sign stands as it is. */
function inlineOf(node: Node, care: Care | null): string {
  let out = "";
  let open: readonly Mark[] = [];
  /** Where the address of the open link began, for one that stands for itself. */
  let from = 0;
  const parts: Node[] = [];
  node.forEach((n) => void parts.push(n));
  const marksOf = (n: Node | undefined) => (n?.marks ?? []).filter((m) => m.type !== schema.marks.code);
  const shut = (m: Mark) => {
    if (m.type !== schema.marks.link) return SIGNS[m.type.name]!;
    const { href, title, bare } = m.attrs as { href: string; title: string; bare: boolean };
    const words = out.slice(from + 1);
    if (bare && (words === href || `http://${words}` === href || `mailto:${words}` === href)) {
      out = out.slice(0, from) + words;
      return "";
    }
    return `](${addressOf(href)}${title && ` "${title.replaceAll('"', '\\"')}"`})`;
  };
  const turn = (to: readonly Mark[]) => {
    const stays = open.findIndex((m, i) => !to[i]?.eq(m));
    const kept = stays < 0 ? open : open.slice(0, stays);
    if (kept.length < open.length) {
      // No sign closes after a space.
      const room = / *$/.exec(out)![0];
      out = out.slice(0, out.length - room.length);
      for (const m of open.slice(kept.length).reverse()) {
        const sign = shut(m); // it may take one away too
        out += sign;
      }
      out += room;
    }
    return to.slice(kept.length);
  };
  const reach = (m: Mark, i: number) => {
    let end = i;
    while (parts[end] && m.isInSet(parts[end]!.marks)) end++;
    return end;
  };
  parts.forEach((n, i) => {
    // What goes on longest opens first, and what is open already stays before it.
    const all = marksOf(n);
    const was = open.filter((m) => m.isInSet(all));
    const to = [...was, ...all.filter((m) => !m.isInSet(was)).sort((a, b) => reach(b, i) - reach(a, i))];
    const comes = turn(to);
    let text = "";
    const inCode = (p: Node | undefined) => !!p && !!schema.marks.code!.isInSet(p.marks);
    if (inCode(n)) {
      // All that stands between the strokes at once.
      if (i && inCode(parts[i - 1])) return;
      const end = parts.findIndex((p, j) => j > i && !inCode(p));
      const all = parts.slice(i, end < 0 ? undefined : end);
      text = codeOf(all.map((p) => p.text ?? "\n").join(""));
    } else if (n.isText) {
      const own = n.text!;
      const first = i === 0 || parts[i - 1]!.type === schema.nodes.soft || parts[i - 1]!.type === schema.nodes.br;
      // An address that stands for itself has no signs.
      const plain = !care || to.some((m) => m.attrs.bare);
      text = plain ? own : marked(own, care, first);
    } else text = n.type === schema.nodes.soft ? "\n" : (n.attrs.raw as string);
    const room = comes.length ? /^ */.exec(text)![0] : "";
    out += room;
    for (const m of comes) {
      if (m.type === schema.marks.link) {
        from = out.length;
        out += "[";
      } else out += SIGNS[m.type.name]!;
    }
    out += text.slice(room.length);
    open = to;
  });
  turn([]);
  return out;
}

const further = (text: string, by: string): string => text.replace(/\n(?=[^\n])/g, `\n${by}`);

/** A block by itself, without the end of its last line. */
function blockOf(node: Node, written: Written, care: Care | null): string {
  const { nodes } = schema;
  const words = () => inlineOf(node, care).trimEnd();
  switch (node.type) {
    case nodes.heading:
      return `${"#".repeat(node.attrs.level)} ${words().replace(/\s*\n\s*/g, " ")}`;
    case nodes.rule:
      return "---";
    case nodes.def:
      return node.attrs.raw;
    case nodes.code_block: {
      const text = node.textContent;
      const most = Math.max(2, ...[...text.matchAll(/^ *(`{3,})/gm)].map((m) => m[1]!.length));
      const was = node.attrs.fence as string;
      const fence = was && (was[0] === "~" || was.length > most) ? was : "`".repeat(most + 1);
      return `${fence}${node.attrs.lang}\n${text}${text && "\n"}${fence}`;
    }
    case nodes.blockquote:
      return allOf(node, written, care)
        .replace(/^(?=.)/gm, "> ")
        .replace(/^$/gm, ">");
    case nodes.bullet_list:
    case nodes.ordered_list: {
      const ordered = node.type === nodes.ordered_list;
      // One that came from a list of the other kind has a sign that says nothing here.
      const own = (i: Node): string => (/\d/.test(i.attrs.sign) === ordered ? i.attrs.sign : "");
      let like = "";
      node.forEach((i) => {
        like ||= own(i);
      });
      like ||= ordered ? "1. " : "- ";
      const between = node.attrs.loose ? "\n\n" : "\n";
      let out = "";
      node.forEach((item, _, i) => {
        const raw = written.of.get(item);
        const last = i === node.childCount - 1;
        const sign = ordered ? like.replace(/\d+/, String(node.attrs.start + i)) : own(item) || like;
        // A number that is another now has to be written.
        if (raw?.startsWith(sign)) {
          out += last || /\n$/.test(raw) ? raw : raw + between;
          return;
        }
        const tick = item.attrs.done === null ? "" : item.attrs.done ? "[x] " : "[ ] ";
        out +=
          sign + tick + further(allOf(item, written, care, between), " ".repeat(sign.length)) + (last ? "" : item.attrs.room || between);
      });
      return out.replace(/\n+$/, "");
    }
    case nodes.table: {
      const rows: string[] = [];
      node.forEach((row) => {
        const cells: string[] = [];
        row.forEach(
          (c) =>
            void cells.push(
              inlineOf(c, care)
                .replace(/(?<!\\)\|/g, "\\|")
                .replace(/\s*\n\s*/g, " "),
            ),
        );
        rows.push(written.of.get(row) ?? `| ${cells.join(" | ")} |`);
      });
      const wide = node.firstChild!.childCount;
      const line = node.attrs.line as string;
      const same = line.replace(/^\s*\||\|\s*$/g, "").split("|").length === wide;
      rows.splice(1, 0, same && line ? line : `|${"---|".repeat(wide)}`);
      return rows.join("\n");
    }
    default:
      return words();
  }
}

/** Blocks one after the other, for what is within another one. */
function allOf(node: Node, written: Written, care: Care | null, between = "\n\n"): string {
  let out = "";
  node.forEach((n, _, i) => {
    out += one(n, written, care);
    const next = node.maybeChild(i + 1);
    if (!next) return;
    out += next.attrs.near ? "\n" : between;
  });
  return out;
}

const one = (node: Node, written: Written, care: Care | null): string =>
  written.of.get(node)?.replace(/\n+$/, "") ?? blockOf(node, written, care);

/** So often one looks whether a word needs its marks: what is more than that keeps them. */
const LOOKS = 100;

/** Written the plain way, with marks only in the words that would mean something else otherwise. */
function anew(node: Node, written: Written): string {
  const as = (care: Care | null): string => blockOf(node, written, care);
  const fits = (text: string): boolean => {
    const { doc } = read([text, ...written.names].join("\n\n"));
    return doc.childCount === 1 + written.names.length && alike(doc.firstChild!, node);
  };
  const plain = as(null);
  if (fits(plain)) return plain;
  const free = new Set<number>();
  const care: Care = { seen: 0, free };
  let text = as(care);
  if (!fits(text)) return text;
  let left = LOOKS;
  /** Frees as many of these as can be, half by half. */
  const without = (from: number, to: number) => {
    if (from >= to || left-- <= 0) return;
    for (let i = from; i < to; i++) free.add(i);
    const now = as({ seen: 0, free });
    if (fits(now)) {
      text = now;
      return;
    }
    for (let i = from; i < to; i++) free.delete(i);
    if (to - from === 1) return;
    const half = (from + to) >> 1;
    without(from, half);
    without(half, to);
  };
  without(0, care.seen);
  return text;
}

/** The same but for how it is written. Room at the ends of a line is nothing in Markdown. */
function alike(a: Node, b: Node): boolean {
  const bare = (n: Node): unknown => {
    const inside: unknown[] = [];
    n.forEach((c, _, i) => {
      const ends = n.inlineContent && !n.type.spec.code && c.isText;
      let text = c.text ?? "";
      if (ends && i === 0) text = text.trimStart();
      if (ends && i === n.childCount - 1) text = text.trimEnd();
      if (!c.isText) inside.push(bare(c));
      else if (text) inside.push([text, c.marks.map((m) => [m.type.name, m.attrs.href])]);
    });
    const { sign: _, room: __, fence: ___, line: ____, loose: _____, near: ______, ...attrs } = n.attrs;
    return [n.type.name, attrs, inside];
  };
  return JSON.stringify(bare(a)) === JSON.stringify(bare(b));
}

/** The document as text. `written`: how it stood in the file that it was read from. */
export function write(doc: Node, written: Written = NOTHING): string {
  const { of, blocks } = written;
  const place = new Map(blocks.map((b, i) => [b, i]));
  const ends = blocks.length ? of.get(blocks.at(-1)!)!.endsWith("\n") : true;
  const now: Node[] = [];
  // A paragraph where nothing is written yet is none in Markdown.
  doc.forEach((n) => void (n.type === schema.nodes.paragraph && !n.content.size && !place.has(n) ? 0 : now.push(n)));
  const there = new Set(now.map((n) => place.get(n)));
  let out = "";
  /** Where in the file the block before this one stood, and whether what stands next to it there may follow as it did. */
  let at = -1;
  let fits = true;
  /** It is still as it was in the file, with what comes after it. */
  let whole = true;
  const apart = () => {
    if (out) out = `${out.replace(/\n+$/, "")}\n\n`;
  };
  for (const n of now) {
    // One that was changed and changed back is the one in the file.
    const was = place.get(n) ?? blocks.findIndex((b, i) => !there.has(i) && b.eq(n));
    if (was >= 0) {
      there.add(was);
      if (was !== at + 1 || !fits) apart();
      out += of.get(blocks[was]!)!;
      at = was;
      fits = whole = true;
      continue;
    }
    // In the place of one that is gone, with the same room around it.
    const gone = there.has(at + 1) ? undefined : blocks[at + 1];
    const same = gone?.type === n.type;
    if (!same || !fits) apart();
    out += of.get(n)?.replace(/^\n+|\n+$/g, "") ?? anew(n, written);
    if (gone) at++;
    if (same) out += /\n*$/.exec(of.get(gone!)!)![0];
    else apart();
    fits = same;
    whole = same;
  }
  if (whole && at === blocks.length - 1) return out;
  const text = out.replace(/\n+$/, "");
  return text + (ends && text ? "\n" : "");
}
