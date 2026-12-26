// Code as pieces that have a colour. Loaded, with the languages, once there is code to show (code.tsx).
import type { Row } from "../review/diff.ts";
import { type Kind, type Language, languageOf, type Rule } from "./languages.ts";

export const KINDS: readonly Kind[] = ["word", "string", "number", "name", "note"];

/** A piece of a line; without a kind it is plain. */
export interface Piece {
  text: string;
  kind?: Kind;
}

/** A part of a language, ready to use. `group`: which group of the pattern stands for the rule. */
interface Part {
  pattern: RegExp;
  rules: { group: number; kind: Rule[0]; next: string | undefined }[];
}

function partOf(rules: Rule[], loose: boolean): Part {
  let group = 1;
  const all = rules.map(([kind, source, next]) => {
    const rule = { group, kind, next };
    group += new RegExp(`${source}|`).exec("")!.length; // its own, and those inside it
    return rule;
  });
  const sources = rules.map(([, source]) => `(${source})`).join("|");
  return { pattern: new RegExp(`\\s+|${sources}|[\\s\\S]`, loose ? "yim" : "ym"), rules: all };
}

const ready = new Map<Language, Record<string, Part>>();
function partsOf(language: Language): Record<string, Part> {
  const parts =
    ready.get(language) ??
    Object.fromEntries(Object.entries(language.parts).map(([name, rules]) => [name, partOf(rules, !!language.loose)]));
  ready.set(language, parts);
  return parts;
}

/** Reads a text from its start, as far as it is asked to, and goes on from its last line when the text has grown. */
export class Lexer {
  /** What has a colour, in order: from, to, and the index of its kind in KINDS. */
  readonly found: number[] = [];
  /** How far it has read. */
  at = 0;
  private text: string;
  private readonly language: Language;
  private readonly parts: Record<string, Part>;
  private stack = ["main"];
  /** The last start of a line that is no part of a longer piece. What stands before it stays as it is. */
  private line = { at: 0, stack: ["main"], found: 0 };

  constructor(text: string, language: Language) {
    this.text = text;
    this.language = language;
    this.parts = partsOf(language);
  }

  /** Read to `end` at least, but not much longer than so many milliseconds. Whether it got there. */
  read(end = this.text.length, ms = Number.POSITIVE_INFINITY): boolean {
    const stop = performance.now() + ms;
    for (let n = 1; this.at < end; n++) {
      if (n % 500 === 0 && performance.now() > stop) return false;
      this.step();
    }
    return true;
  }

  private step(): void {
    const { pattern, rules } = this.parts[this.stack.at(-1)!]!;
    const from = this.at;
    pattern.lastIndex = from;
    const m = pattern.exec(this.text)!;
    this.at = pattern.lastIndex;
    const rule = rules.find((r) => m[r.group] !== undefined);
    if (!rule) {
      if (m[0].includes("\n")) this.line = { at: this.at, stack: [...this.stack], found: this.found.length };
      return;
    }
    const kind = rule.kind === "id" ? this.kindOf(m[0], from) : rule.kind;
    if (kind) this.found.push(from, this.at, KINDS.indexOf(kind));
    const { next } = rule;
    if (!next) return;
    if (next === "-" || next[0] === "=") this.stack.pop();
    if (next !== "-") this.stack.push(next.replace("=", ""));
  }

  /** Go on with a longer text that begins as this one. Says from where on the pieces may be others than before. */
  grow(text: string): number {
    this.text = text;
    this.at = this.line.at;
    this.stack = [...this.line.stack];
    this.found.length = this.line.found;
    return this.at;
  }

  private kindOf(id: string, from: number): Kind | "" {
    const { words, values, loose } = this.language;
    const word = loose ? id.toLowerCase() : id;
    // After a dot it is a member, whatever its name; after three it is not.
    const member = this.text[from - 1] === "." && this.text[from - 2] !== ".";
    if (!member && words.has(word)) return "word";
    if (!member && values.has(word)) return "number";
    return this.text[from + id.length] === "(" ? "name" : "";
  }
}

/** The lines of a text from `start` on, in pieces. `found` as a Lexer has it, from its index `first` on. */
function linesOf(text: string, found: readonly number[], start = 0, first = 0): Piece[][] {
  const out: Piece[][] = [[]];
  const add = (from: number, to: number, kind?: Kind) => {
    text
      .slice(from, to)
      .split("\n")
      .forEach((part, i) => {
        if (i) out.push([]);
        if (part) out.at(-1)!.push(kind ? { text: part, kind } : { text: part });
      });
  };
  let at = start;
  for (let i = first; i < found.length; i += 3) {
    const [from, to] = [found[i]!, found[i + 1]!];
    add(at, from);
    add(from, to, KINDS[found[i + 2]!]);
    at = to;
  }
  add(at, text.length);
  return out;
}

/** A code block. While it is being written only its end is read again, and the lines before that stay the same objects. */
export class Block {
  private readonly lexer: Lexer | null;
  private text: string;
  /** Null in a language that stays plain. */
  lines: Piece[][] | null;
  readonly name: string;

  constructor(text: string, name: string) {
    const language = languageOf(name);
    this.name = name;
    this.text = text;
    this.lexer = language ? new Lexer(text, language) : null;
    this.lexer?.read();
    this.lines = this.lexer && linesOf(text, this.lexer.found);
  }

  /** Go on with a longer text. False when it is another one. */
  grow(text: string): boolean {
    if (!text.startsWith(this.text)) return false;
    if (this.lexer && this.lines && text.length > this.text.length) {
      const from = this.lexer.grow(text);
      const known = this.lexer.found.length;
      this.lexer.read();
      const last = text.slice(from).split("\n").length;
      const kept = text.split("\n").length - last;
      this.lines = [...this.lines.slice(0, kept), ...linesOf(text, this.lexer.found, from, known)];
    }
    this.text = text;
    return true;
  }
}

/** The pieces of the rows of a change; null in a language that stays plain. Each side is read as the text it is. */
export function rowsOf(rows: readonly Row[], name: string): Piece[][] | null {
  const language = languageOf(name);
  if (!language) return null;
  const out: Piece[][] = rows.map(() => []);
  let [old, now]: [number[], number[]] = [[], []];
  const read = (side: number[]) => {
    const text = side.map((i) => (rows[i] as { text: string }).text).join("\n");
    const lexer = new Lexer(text, language);
    lexer.read();
    linesOf(text, lexer.found).forEach((line, n) => {
      if (n < side.length) out[side[n]!] = line;
    });
  };
  const close = () => {
    read(old);
    read(now); // last: a line that did not change is drawn as it is now
    [old, now] = [[], []];
  };
  for (const [i, { kind }] of rows.entries()) {
    if (kind === "gap") close();
    if (kind === "same" || kind === "del") old.push(i);
    if (kind === "same" || kind === "add") now.push(i);
  }
  close();
  return out;
}

export { languageOf };
