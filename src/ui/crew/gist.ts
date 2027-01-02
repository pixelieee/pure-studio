// Long texts in a few words: which part of the work a worker was given, and how much of a message shows before all of
// it is asked for. Nothing here looks for words: an instruction is held against those of the others.
import { type Block, blocks, type Inline } from "../talk/prose/markdown.ts";

const COLON = /[:：]\s*$/;
const wordsIn = (parts: readonly Inline[]): string =>
  parts
    .map((p) => (p.kind === "br" ? " " : p.kind === "text" || p.kind === "code" || p.kind === "link" ? p.text : wordsIn(p.parts)))
    .join("");

/** The paragraphs of a text without its marks. Code and tables are left out, and so are words that only announce them. */
function paragraphs(list: readonly Block[]): string[] {
  return list.flatMap((b, i) => {
    switch (b.kind) {
      case "p":
      case "h": {
        const text = wordsIn(b.parts).replace(/\s+/g, " ").trim();
        const next = list[i + 1]?.kind;
        // A table begins as a line of words, while it is written.
        return text && !text.startsWith("|") && !(COLON.test(text) && (next === "code" || next === "table")) ? [text] : [];
      }
      case "list":
        return b.items.flatMap((i) => paragraphs(i.blocks));
      case "quote":
        return paragraphs(b.blocks);
      default:
        return [];
    }
  });
}

/** Where each sentence begins. A colon ends one too: "Your task:" is said to everybody. */
function sentences(text: string): { at: number; text: string }[] {
  let at = 0;
  return text.split(/(?<=[。！？；：]|[.!?;:]\s)/).map((s) => {
    const one = { at, text: s.trim() };
    at += s.length;
    return one;
  });
}

const read = (text: string) => paragraphs(blocks(text));

/** The first words of a text, in one line. Items of a list are set apart. */
export const gist = (text: string): string =>
  read(text.slice(0, 4000)).reduce(
    (all, p) => all + (/[。！？；：]$/.test(all) ? "" : /[.!?;:]$/.test(all) ? " " : all && " · ") + p,
    "",
  ) || text.trim().split("\n", 1)[0]!;

/** What is left of an instruction without the sentences at its beginning that `others` have too. */
function own(instruction: string, others: readonly string[]): string {
  const told = new Set(others.flatMap(read).flatMap((p) => sentences(p).map((s) => s.text)));
  const mine = read(instruction);
  for (const p of mine) {
    const first = sentences(p).find((s) => s.text && !told.has(s.text));
    if (first) return p.slice(first.at).trim();
  }
  return mine[0] ?? instruction.trim();
}

/** Words shorter than this are read faster than they are missed. */
const SHORT = 10;

/** How much all of these begin with, up to the end of a word and outside of brackets; 0 when that is little. */
function shared(texts: readonly string[]): number {
  const [one = "", ...rest] = texts;
  let end = rest.length ? one.length : 0;
  for (const t of rest) while (!t.startsWith(one.slice(0, end))) end--;
  const inWord = (at: number) => texts.some((t) => /[\w./-]{2}/.test(t.slice(at - 1, at + 1)));
  const inside = (at: number) =>
    (one.slice(0, at).match(/[([{（【「《]/g) ?? []).length !== (one.slice(0, at).match(/[)\]}）】」》]/g) ?? []).length;
  while (end > 0 && (inWord(end) || inside(end))) end--;
  return end < SHORT || texts.some((t) => !t.slice(end).trim()) ? 0 : end;
}

/**
 * The part of the work each of these instructions gives: the main agent begins them all with the same words, and only
 * what is said to one worker alone tells it from the others.
 */
export function partsOf(instructions: readonly string[]): string[] {
  const parts = instructions.map((text, i) => own(text, instructions.toSpliced(i, 1)));
  const from = shared(parts);
  return parts.map((p) => p.slice(from).trim());
}

/** Lines of code that show when a message has little else to begin with. */
const LINES = 3;

/** The beginning of a message, as Markdown, that ends before its code: a block is never cut in two. */
export function opening(text: string): string {
  const fence = /^[ \t]*(?:[-*+] |\d+[.)] )?[ \t]*(`{3,}|~{3,}).*$/m.exec(text);
  if (!fence) return text;
  const before = text.slice(0, fence.index).trimEnd();
  // "Please run:" stands over nothing without what follows it.
  const said = before.replace(/(?:^|\n)[^\n]*[:：]$/, "").trimEnd();
  if (said) return said;
  const lines = text.slice(fence.index + fence[0].length + 1).split("\n");
  const end = lines.findIndex((l) => l.trim().startsWith(fence[1]!));
  if (end >= 0 && end <= LINES) return `${text.slice(0, fence.index)}${fence[0]}\n${lines.slice(0, end + 1).join("\n")}`;
  return `${text.slice(0, fence.index)}${fence[0]}\n${lines.slice(0, LINES).join("\n")}\n${fence[1]}`;
}
