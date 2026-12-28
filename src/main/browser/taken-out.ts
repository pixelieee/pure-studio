// Takes passwords out of a text, however a page or an address writes them. A text that goes to a model passes here last,
// and pictures are covered where this finds one. The text is hostile, so it is compared character by character, which
// takes no longer for one text than for another of its length. Pure.

/** A password that this app has filled in, and the name that goes with it. */
export interface Given {
  name: string;
  password: string;
}
type Range = [from: number, to: number];

export interface TakesOut {
  /** The text without them. */
  from(text: string): string;
  /** Where they stand in it. */
  find(text: string): Range[];
}

const INSTEAD = "[saved password]";
/** One that is shorter is only one where it stands alone, or every word would have it. */
const SHORT = 4;
/** So much of the beginning of one is enough before "…", where a text was cut off. */
const BEGUN = 4;
/** So often a text may be encoded once more, as an address in an address is. */
const DEEP = 3;

/** A text by its code units, and where each came from. */
interface Chars {
  chars: string[];
  at: Range[];
}

/** A character in an address, in JSON or in HTML. */
const CODED = /((?:%[\da-f]{2})+)|\\u([\da-f]{4})|&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi;
const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const ofCode = (code: number): string => (code <= 0x10ffff ? String.fromCodePoint(code) : "");

function decoded({ chars, at }: Chars): Chars {
  const out: Chars = { chars: [], at: [] };
  const text = chars.join("");
  const keep = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      out.chars.push(chars[i]!);
      out.at.push(at[i]!);
    }
  };
  let done = 0;
  for (const m of text.matchAll(CODED)) {
    const [all, bytes, unit, decimal, hex, name] = m;
    keep(done, m.index);
    done = m.index + all.length;
    const from: Range = [at[m.index]![0], at[done - 1]![1]];
    const says = bytes
      ? Buffer.from(bytes.replaceAll("%", ""), "hex").toString()
      : name
        ? ENTITY[name.toLowerCase()]!
        : unit
          ? String.fromCharCode(Number.parseInt(unit, 16))
          : ofCode(decimal ? Number(decimal) : Number.parseInt(hex!, 16));
    for (const c of says.split("")) {
      out.chars.push(c);
      out.at.push(from);
    }
  }
  keep(done, chars.length);
  return out;
}

/** What may stand between two characters of a password, or be lost there. */
const LOOSE = /[\s\p{Cf}\\+]/u;
/** Only what tells one password from another, whatever a page does to its letters. */
function plain({ chars, at }: Chars): Chars {
  const out: Chars = { chars: [], at: [] };
  for (let i = 0; i < chars.length; i++) {
    const pair = /^[\ud800-\udbff][\udc00-\udfff]$/.test(chars[i]! + chars[i + 1]);
    const c = pair ? chars[i]! + chars[i + 1] : chars[i]!;
    const from: Range = [at[i]![0], at[pair ? ++i : i]![1]];
    if (LOOSE.test(c)) continue;
    for (const p of (c === "…" ? c : c.normalize("NFKD").toLowerCase()).split("")) {
      out.chars.push(p);
      out.at.push(from);
    }
  }
  return out;
}

const charsOf = (text: string): Chars => ({ chars: text.split(""), at: Array.from({ length: text.length }, (_, i): Range => [i, i + 1]) });
const plainly = (text: string): string => plain(charsOf(text)).chars.join("");

/** Whether there is anything in a password by which it can be found. */
export const isFindable = (password: string): boolean => plainly(password) !== "";

/** The parts of what base64 makes of a text that are the same wherever it stands in one. */
function inBase64(text: string): string[] {
  const bytes = Buffer.from(text);
  if (bytes.length < 6) return [];
  return [0, 1, 2].flatMap((shift) => {
    const all = Buffer.concat([Buffer.alloc(shift), bytes]);
    const same = all.toString("base64").slice([0, 2, 3][shift], Math.floor((all.length * 8) / 6));
    return [same, same.replaceAll("+", "-").replaceAll("/", "_")];
  });
}

/** Where a word stands in a text, each place once. */
function placesOf(word: string, text: string): number[] {
  const out: number[] = [];
  for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + word.length)) out.push(i);
  return out;
}

const LETTER = /[\p{L}\p{N}]/u;

function placesIn(text: string, words: readonly string[], coded: readonly string[]): Range[] {
  const found = coded.flatMap((c) => placesOf(c, text).map((i): Range => [i, i + c.length]));
  let level = charsOf(text);
  for (let deep = 0; deep <= DEEP; deep++) {
    const { chars, at } = plain(level);
    const line = chars.join("");
    const range = (from: number, to: number): Range => [at[from]![0], at[to - 1]![1]];
    for (const word of words) {
      for (const i of placesOf(word, line)) {
        const [from, to] = range(i, i + word.length);
        if (word.length >= SHORT || !(LETTER.test(text[from - 1] ?? "") || LETTER.test(text[to] ?? ""))) found.push([from, to]);
      }
      for (const end of placesOf("…", line))
        for (let n = Math.min(end, word.length - 1); n >= BEGUN; n--)
          if (line.startsWith(word.slice(0, n), end - n)) {
            found.push(range(end - n, end));
            break;
          }
    }
    const next = decoded(level);
    if (next.chars.length === level.chars.length) break;
    level = next;
  }
  return found;
}

/** Each part of the text once, in order. What escapes the first character goes with it, or it would escape what comes in its place. */
function joined(text: string, found: Range[]): Range[] {
  const out: Range[] = [];
  for (const [start, to] of found.toSorted((a, b) => a[0] - b[0])) {
    let from = start;
    while (text[from - 1] === "\\") from--;
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

export function takesOut(given: readonly Given[]): TakesOut {
  const words = [...new Set(given.map((g) => plainly(g.password)))].filter(Boolean);
  const coded = [...new Set(given.flatMap(({ name, password }) => [...inBase64(password), ...inBase64(`${name}:${password}`)]))];
  const find = (text: string): Range[] => (words.length ? joined(text, placesIn(text, words, coded)) : []);
  return {
    find,
    from: (text) => {
      let at = 0;
      const parts = find(text).map(([from, to]) => {
        const before = text.slice(at, from);
        at = to;
        return before + INSTEAD;
      });
      return parts.join("") + text.slice(at);
    },
  };
}
