// The Markdown that models write, as data: blocks, and inline parts inside them. A library reads it; here are only what
// Chinese text needs beyond the standard, and what the window makes of it. Never HTML: the window makes elements from
// this, so nothing a model writes can become markup.
import { Marked, type MarkedToken, type Token, Tokenizer, type Tokens } from "marked";

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em" | "del"; parts: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string }
  /** Leads to something that is no page of the web: a file of the project, or a heading. `raw`: as it was written. */
  | { kind: "near"; picture: boolean; text: string; href: string; raw: string }
  /** A line ends here. */
  | { kind: "br" };

/** `done`: an item that can be ticked, and whether it is. */
export interface Item {
  blocks: Block[];
  done?: boolean;
}

export type Block =
  | { kind: "p"; parts: Inline[] }
  | { kind: "h"; level: number; parts: Inline[] }
  | { kind: "list"; ordered: boolean; start: number; items: Item[] }
  /** `open`: its end has not come. */
  | { kind: "code"; lang: string; text: string; open?: true }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][]; sides: ("left" | "center" | "right" | null)[] }
  | { kind: "rule" };

// Chinese punctuation ends it: most often no space stands before it.
const ADDRESS =
  /^(?:https?:\/\/|www\.)[^\s<>()，。；、：！？（）【】《》「」『』“”‘’…]*[^\s<>()，。；、：！？（）【】《》「」『』“”‘’….,:;!?'"*~]/;
/** What stands below the names of a table. */
const DASHES = /^[^\n]*\|[^\n]*\n *\|? *:?-/;
/** Strong words, where the standard sees none: it wants a space or a mark outside of `**“so”**`, which Chinese has not. */
const STRONG = /^\*\*(?![\s*])((?:[^*]|\*(?!\*))*[^\s*])\*\*(?!\*)/;

const standard = Tokenizer.prototype;
const reader = new Marked({
  gfm: true,
  tokenizer: {
    emStrong(text, masked, before = "") {
      // The lines around the name in __init__ are no marks, nor are the stars of 2*3*4 and of packages/*/src.
      const name = /^__[a-z]\w*__/i.exec(text)?.[0];
      if (name) return { type: "text", raw: name, text: name, escaped: false } as unknown as Tokens.Strong;
      if (/^\*(?!\*)/.test(text) && (/[a-z0-9/]/i.test(before) || /^\*[/.]/.test(text))) return undefined;
      // In `masked` code and links are blotted out, so that no star in them counts.
      const found = STRONG.exec(masked.slice(-text.length));
      if (!found) return standard.emStrong.call(this, text, masked, before);
      const raw = text.slice(0, found[0].length);
      const inner = raw.slice(2, -2);
      return { type: "strong", raw, text: inner, tokens: this.lexer.inlineTokens(inner) };
    },
    url(text) {
      const found = ADDRESS.exec(text)?.[0];
      if (!found) return /^(?:https?:|www\.)/.test(text) ? undefined : standard.url.call(this, text);
      const href = found.startsWith("www.") ? `http://${found}` : found;
      return { type: "link", raw: found, text: found, href, tokens: [{ type: "text", raw: found, text: found, escaped: false }] };
    },
    // The standard cuts a cell at a stroke in code too, and drops what is then too much for the row: `ln|z|` would be lost.
    table(text) {
      if (!DASHES.test(text)) return undefined;
      const rows = text.slice(0, /\n[ \t]*(?:\n|$)/.exec(text)?.index ?? text.length);
      const kept = rows.replace(/(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g, (code) => code.replace(/(?<!\\)\|/g, "\\|"));
      const found = standard.table.call(this, kept);
      if (!found) return undefined;
      const lines = found.raw.replace(/\n+$/, "").split("\n").length;
      return { ...found, raw: rows.split("\n").slice(0, lines).join("\n") };
    },
    // One line alone stands for "about" in many texts.
    del: (text) => (text.startsWith("~~") ? false : undefined),
    // A note at the foot is no address that a link leads to.
    def: (text) => (/^ {0,3}\[\^/.test(text) ? undefined : false),
    // A star that is all there is yet begins strong words far more often than a list.
    list: (text) => (/^ {0,3}\*\s*$/.test(text) ? undefined : false),
    // Words with a single dash below are words, and the dash begins a list that is being written.
    lheading: (text) => (/^[^\n]+(?:\n[^\n]+)*?\n {0,3}-{1,2} *(?:\n|$)/.test(text) ? undefined : false),
    // Markup is text like any other, and what is in it is read on; only the end of a line counts.
    html: () => undefined,
    tag: (text) => {
      const raw = /^<br ?\/?>/i.exec(text)?.[0];
      return raw ? ({ type: "br", raw } as unknown as Tokens.Tag) : undefined;
    },
  },
});

/** Text as the library gives it: put together, what each was made of is the text again. For changing a document (pane/paper/edit). */
export const tokensOf = (text: string): readonly Token[] => reader.lexer(text);

/** Text to blocks. An unclosed code fence runs to the end, as it does while a reply streams in. */
export function blocks(text: string): Block[] {
  try {
    return blocksOf(reader.lexer(text));
  } catch {
    // Nested deeper than anything that is meant.
    return [{ kind: "p", parts: [{ kind: "text", text }] }];
  }
}

const blocksOf = (tokens: readonly Token[]): Block[] => tokens.flatMap((t) => blockOf(t) ?? []);

function blockOf(token: Token): Block | null {
  const t = token as MarkedToken;
  switch (t.type) {
    case "space":
    case "def":
    case "checkbox":
      return null;
    case "heading":
      return { kind: "h", level: t.depth, parts: partsOf(t.tokens) };
    case "hr":
      return { kind: "rule" };
    case "blockquote":
      return { kind: "quote", blocks: blocksOf(t.tokens) };
    case "code": {
      const open = t.codeBlockStyle !== "indented" && !ended(t.raw);
      return { kind: "code", lang: /^[\w+#.-]*/.exec(t.lang ?? "")![0], text: t.text, ...(open && { open }) };
    }
    case "list":
      return {
        kind: "list",
        ordered: t.ordered,
        start: t.start || (t.ordered && t.start === 0 ? 0 : 1),
        items: t.items.map((i) => ({ blocks: blocksOf(i.tokens), ...(i.task && { done: !!i.checked }) })),
      };
    case "table":
      return {
        kind: "table",
        head: t.header.map((c) => partsOf(c.tokens)),
        rows: t.rows.map((r) => r.map((c) => partsOf(c.tokens))),
        sides: t.align,
      };
    default:
      return { kind: "p", parts: partsOf("tokens" in t && t.tokens ? t.tokens : [t]) };
  }
}

/** Whether the last line of a fence closes it. */
function ended(raw: string): boolean {
  const lines = raw.trimEnd().split("\n");
  const mark = /^ *(`{3,}|~{3,})/.exec(lines[0]!)?.[1] ?? "";
  const last = lines.at(-1)!.trim();
  return lines.length > 1 && last.startsWith(mark) && !last.replaceAll(mark[0]!, "");
}

function partsOf(tokens: readonly Token[]): Inline[] {
  const out: Inline[] = [];
  const say = (text: string) => {
    const before = out.at(-1);
    if (before?.kind === "text") before.text += text;
    else if (text) out.push({ kind: "text", text });
  };
  for (const token of tokens) {
    const t = token as MarkedToken;
    switch (t.type) {
      case "strong":
      case "em":
      case "del":
        out.push({ kind: t.type, parts: partsOf(t.tokens) });
        break;
      case "codespan":
        out.push({ kind: "code", text: t.text });
        break;
      case "br":
        out.push({ kind: "br" });
        break;
      case "link":
      case "image":
        // Nothing of the web is loaded for a picture: a link leads there. Another scheme than that stays as it was written.
        if (/^https?:\/\//i.test(t.href)) out.push({ kind: "link", text: wordsOf(t.tokens) || t.text || t.href, href: t.href });
        else if (t.href && !/^(?![a-z]:[\\/])[a-z][a-z\d+.-]*:|^[\\/]{2}/i.test(t.href))
          out.push({ kind: "near", picture: t.type === "image", text: wordsOf(t.tokens) || t.text, href: t.href, raw: t.raw });
        else say(t.raw);
        break;
      case "text":
        // A line of a list holds parts of its own.
        if (t.tokens) for (const part of partsOf(t.tokens)) part.kind === "text" ? say(part.text) : out.push(part);
        else say(t.text);
        break;
      default:
        say("text" in t && t.type === "escape" ? t.text : t.raw);
    }
  }
  return out;
}

/** The words of parts, without their marks. */
const wordsOf = (tokens: readonly Token[] = []): string =>
  tokens.map((t) => ("tokens" in t && t.tokens?.length ? wordsOf(t.tokens) : "text" in t ? t.text : t.raw)).join("");
