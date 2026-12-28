// The part of Markdown models write, as data: blocks, and inline parts inside them. Never HTML: the window makes
// elements from this, so nothing a model writes can become markup.

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em"; parts: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string };

export type Block =
  | { kind: "p"; parts: Inline[] }
  | { kind: "h"; level: number; parts: Inline[] }
  | { kind: "list"; ordered: boolean; start: number; items: Block[][] }
  /** `open`: its end has not come. */
  | { kind: "code"; lang: string; text: string; open?: true }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] }
  | { kind: "rule" };

const LINK = /\[([^\]\n]{1,500})\]\((https?:\/\/[^\s)]+)\)/y;
// Chinese punctuation ends it: most often no space stands before it.
const URL_ = /https?:\/\/[^\s<>()，。；、：！？（）【】《》「」『』“”‘’…]*[^\s<>()，。；、：！？（）【】《》「」『』“”‘’….,:;!?'"]/y;
const at = (re: RegExp, text: string, i: number) => {
  re.lastIndex = i;
  return re.exec(text);
};
const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);

/** Inline parts of a text. One pass: a mark with no partner is remembered, so it is searched for once. */
export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  const alone = new Set<string>(); // marks that have no partner from here on
  let plain = "";
  const push = (part: Inline) => {
    if (plain) out.push({ kind: "text", text: plain });
    plain = "";
    out.push(part);
  };
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (c === "`") {
      let n = 1;
      while (text[i + n] === "`") n++;
      const mark = "`".repeat(n);
      let end = alone.has(mark) ? -1 : text.indexOf(mark, i + n);
      while (end >= 0 && text[end + n] === "`") {
        while (text[end] === "`") end++;
        end = text.indexOf(mark, end);
      }
      if (end < 0) {
        alone.add(mark);
        plain += mark;
        i += n;
      } else {
        push({ kind: "code", text: text.slice(i + n, end).replace(/^ (.+) $/s, "$1") });
        i = end + n;
      }
    } else if (c === "*") {
      const mark = text[i + 1] === "*" ? "**" : "*";
      const from = i + mark.length;
      // One star opens only at the edge of a word, so 2*3 and packages/*/src stay as they are.
      const opens = !isSpace(text[from]) && text[from] !== "*" && (mark === "**" || !(isWord(text[i - 1]) || text[i - 1] === "/"));
      let end = opens && !alone.has(mark) ? text.indexOf(mark, from + 1) : -1;
      if (end < 0 && opens) alone.add(mark);
      if (end >= 0 && (isSpace(text[end - 1]) || (mark === "*" && (text[end + 1] === "*" || isWord(text[end + 1]))))) end = -1;
      if (end < 0) {
        plain += mark;
        i = from;
      } else {
        push({ kind: mark === "**" ? "strong" : "em", parts: inline(text.slice(from, end)) });
        i = end + mark.length;
      }
    } else {
      const m = c === "[" ? at(LINK, text, i) : c === "h" ? at(URL_, text, i) : null;
      if (m) {
        push({ kind: "link", text: m[1] ?? m[0], href: m[2] ?? m[0] });
        i += m[0].length;
      } else {
        plain += c;
        i++;
      }
    }
  }
  if (plain) out.push({ kind: "text", text: plain });
  return out;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)(.*)$/;
const HEAD = /^ {0,3}(#{1,6})\s+(.*?)\s*#*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const DASHES = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const split = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/);
const cells = (row: string) => split(row).map((c) => inline(c.trim().replace(/\\\|/g, "|")));
/** Whether a table begins with this line, by the dashes of the next one. */
const isTable = (line: string, next = "") => line.includes("|") && DASHES.test(next);
/** One right below a text has to have as many dashes as names: there they may be a line of their own. */
const cutsIn = (line: string, next = "") => isTable(line, next) && split(line).length === split(next).length;

/** Text to blocks. An unclosed code fence runs to the end, as it does while a reply streams in. */
export function blocks(text: string, depth = 0): Block[] {
  if (depth > 8) return [{ kind: "p", parts: [{ kind: "text", text }] }];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const fence = FENCE.exec(line);
    const head = HEAD.exec(line);
    const item = ITEM.exec(line);
    if (!line.trim()) i++;
    else if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !(lines[i]!.trim().startsWith(fence[1]!) && !lines[i]!.trim().slice(fence[1]!.length).trim()); i++)
        body.push(lines[i]!);
      const open = i++ >= lines.length;
      out.push({ kind: "code", lang: fence[2]!, text: body.join("\n"), ...(open && { open }) });
    } else if (head) {
      out.push({ kind: "h", level: head[1]!.length, parts: inline(head[2]!) });
      i++;
    } else if (RULE.test(line)) {
      out.push({ kind: "rule" });
      i++;
    } else if (/^ {0,3}>/.test(line)) {
      const body: string[] = [];
      for (; i < lines.length && /^ {0,3}>/.test(lines[i]!); i++) body.push(lines[i]!.replace(/^ {0,3}> ?/, ""));
      out.push({ kind: "quote", blocks: blocks(body.join("\n"), depth + 1) });
    } else if (item) {
      const ordered = /\d/.test(item[2]!);
      const items: Block[][] = [];
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]!);
        if (!m || /\d/.test(m[2]!) !== ordered) break;
        const indent = m[1]!.length + m[2]!.length + Math.max(1, m[3]!.length);
        const body = [m[4]!];
        for (i++; i < lines.length; i++) {
          const l = lines[i]!;
          const deeper = l.length - l.trimStart().length >= Math.min(indent, 2);
          if (l.trim() ? !deeper : !(lines[i + 1] ?? "").startsWith("  ")) break;
          body.push(l.replace(new RegExp(`^ {0,${indent}}`), ""));
        }
        items.push(blocks(body.join("\n"), depth + 1));
        while (i < lines.length && !lines[i]!.trim() && ITEM.test(lines[i + 1] ?? "")) i++;
      }
      out.push({ kind: "list", ordered, start: ordered ? Number.parseInt(item[2]!, 10) : 1, items });
    } else if (isTable(line, lines[i + 1])) {
      const head = cells(line);
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && lines[i]!.includes("|"); i++) rows.push(cells(lines[i]!));
      out.push({ kind: "table", head, rows });
    } else {
      const body = [line];
      for (
        i++;
        i < lines.length &&
        lines[i]!.trim() &&
        !FENCE.test(lines[i]!) &&
        !HEAD.test(lines[i]!) &&
        !ITEM.test(lines[i]!) &&
        !cutsIn(lines[i]!, lines[i + 1]) &&
        !/^ {0,3}>/.test(lines[i]!);
        i++
      )
        body.push(lines[i]!);
      out.push({ kind: "p", parts: inline(body.join("\n")) });
    }
  }
  return out;
}
