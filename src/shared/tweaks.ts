// What an agent leaves the user to set in a page: a colour, a distance, dark or light. The value stands in the HTML of the page and
// nowhere else, as a variable of its style sheet or an attribute of its root, so both always read the same one.
import { type ChildNode, type Declaration, parse } from "postcss";

export interface Option {
  name: string;
  value: string;
}

/** `was`: the value that the agent gave it, once the user has set another. `sets`: a variable of `:root` such as `--accent`, or an attribute of the html tag such as `data-density`. One of `options`, a number
 *  between two others, or else a colour. */
export type Tweak = { name: string; sets: string; was?: string } & (
  | { options: readonly Option[] }
  | { from: number; to: number; step?: number }
  | object
);

/** More than these are no few, and more characters are no value. */
const MOST = { tweaks: 12, options: 12, name: 60, value: 200 };
/** What would end the place where a value stands. */
const ENDS = { "--": /[;{}<>\n]/, da: /["&<>\n]/ };
const kindOf = (sets: string) => sets.slice(0, 2) as keyof typeof ENDS;

/** An on and off: two values that say so. */
export const isSwitch = (options: readonly Option[]): boolean =>
  options.length === 2 && ["on", "off"].every((v) => options.some((o) => o.value === v));

/** A number and what it is measured in; null for what is none. */
export function numberIn(value: string): { n: number; unit: string } | null {
  const [, n, unit = ""] = /^(-?(?:\d+\.?\d*|\.\d+))([a-z]*|%)$/i.exec(value) ?? [];
  return n === undefined ? null : { n: Number(n), unit };
}

interface Place {
  value: string;
  from: number;
  to: number;
}

/** Where the variable of this name gets its value for the whole page: what is said last counts, and what is said for some cases only, not at all. */
function variableIn(css: string, name: string): Place | null {
  const all: Declaration[] = [];
  const look = (nodes: readonly ChildNode[]) => {
    for (const n of nodes) {
      if (n.type === "atrule" && n.name === "layer") look(n.nodes ?? []);
      if (n.type === "rule" && n.selectors.some((s) => s === ":root" || s === "html"))
        all.push(...n.nodes.filter((d) => d.type === "decl" && d.prop === name).map((d) => d as Declaration));
    }
  };
  try {
    look(parse(css).nodes);
  } catch {
    return null;
  }
  const said = all.at(-1);
  const begins = said?.source?.start?.offset;
  if (!said || begins === undefined) return null;
  const value = said.value.trim();
  const from = css.indexOf(value, begins + name.length + 1);
  return from < 0 ? null : { value, from, to: from + value.length };
}

function placeOf(html: string, sets: string): Place | null {
  if (kindOf(sets) === "--") {
    for (const sheet of [...html.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)].reverse()) {
      const at = variableIn(sheet[2]!, sets);
      const begins = sheet.index + sheet[1]!.length;
      if (at) return { value: at.value, from: begins + at.from, to: begins + at.to };
    }
    return null;
  }
  const root = /<html\b[^>]*>/i.exec(html);
  const said = root && new RegExp(`(\\s${sets}\\s*=\\s*)("[^"]*"|'[^']*')`, "i").exec(root[0]);
  if (!said) return null;
  const from = root.index + said.index + said[1]!.length + 1;
  const value = said[2]!.slice(1, -1);
  return { value, from, to: from + value.length };
}

/** The value it has in this page; null where the page has no such thing. */
export const valueIn = (html: string, { sets }: Tweak): string | null => placeOf(html, sets)?.value ?? null;

/** The page with another value. Nothing else in it changes. */
export function withValue(html: string, { sets }: Tweak, value: string): string {
  const at = placeOf(html, sets);
  return at && !ENDS[kindOf(sets)].test(value) ? html.slice(0, at.from) + value + html.slice(at.to) : html;
}

/** Whether these are the same page but for the values of its tweaks. */
export function sameBut(tweaks: readonly Tweak[], one: string, other: string): boolean {
  if (one === other) return true;
  const plain = (html: string) => tweaks.reduce((is, t) => withValue(is, t, "0"), html);
  return !!tweaks.length && plain(one) === plain(other);
}

/** Whether a script of the page looks at it: then the page has to begin anew for another value, and a style is not enough. */
export const isRead = (html: string, { sets }: Tweak): boolean => {
  const word = sets.replace(/^data-/, "").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const names = new RegExp(`${sets}(?![\\w-])${kindOf(sets) === "--" ? "" : `|dataset\\s*(?:\\.\\s*|\\[\\s*["'\`])${word}\\b`}`);
  return [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].some((s) => names.test(s[1]!));
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** A colour as CSS writes it. Three bare numbers are one only within `hsl()`. */
const isColour = (v: string): boolean => /^(#[\da-f]{3,8}|[a-z]+|(?!var\b)[a-z-]+\(.+\))$/i.test(v);
const isText = (v: unknown, most: number): v is string => typeof v === "string" && !!v.trim() && v.length <= most;

/** A tweak from what a file or an agent gives; for what is none, one sentence on why. */
function tweakFrom(v: unknown): Tweak | string {
  if (!isObject(v) || !isText(v.name, MOST.name)) return `"name" has to be 1 to ${MOST.name} characters.`;
  const { sets } = v;
  if (typeof sets !== "string" || !/^(--[\w-]{1,40}|data-[a-z][a-z\d-]{0,40})$/.test(sets) || sets === "data-start")
    return '"sets" has to be a CSS variable such as "--accent", or an attribute of the html tag such as "data-density". "data-start" is taken.';
  const base = { name: v.name, sets };
  if (v.options !== undefined) {
    const list = Array.isArray(v.options) ? v.options : [];
    const options = list.flatMap((o): Option[] =>
      isObject(o) && isText(o.value, MOST.value) && !ENDS[kindOf(sets)].test(o.value)
        ? [{ value: o.value, name: isText(o.name, MOST.name) ? o.name : o.value }]
        : [],
    );
    if (options.length !== list.length || list.length < 2 || list.length > MOST.options)
      return `"options" has to be a list of 2 to ${MOST.options} {name, value}.`;
    return { ...base, options };
  }
  const { from, to, step } = v;
  if (from !== undefined || to !== undefined) {
    if (typeof from !== "number" || typeof to !== "number" || !(from < to)) return '"from" has to be a number below "to".';
    return { ...base, from, to, ...(typeof step === "number" && step > 0 && step <= to - from && { step }) };
  }
  return kindOf(sets) === "--" ? base : '"options", or "from" and "to", are missing: only a variable can be a colour.';
}

/** Those of a file: what is none is left out. */
export const tweaksFrom = (v: unknown): Tweak[] =>
  (Array.isArray(v) ? v.slice(0, MOST.tweaks) : []).flatMap((given) => {
    const t = tweakFrom(given);
    if (typeof t === "string") return [];
    const { was } = given as { was?: unknown };
    return typeof was === "string" && was.length <= MOST.value && !ENDS[kindOf(t.sets)].test(was) ? [{ ...t, was }] : [t];
  });

/** Those that an agent gives for this page. Throws what is wrong, in words for it. */
export function tweaksFor(html: string, v: unknown): Tweak[] {
  if (!Array.isArray(v) || v.length > MOST.tweaks) throw new Error(`"tweaks" has to be a list of ${MOST.tweaks} at most.`);
  return v.map((given: unknown) => {
    const wrong = (why: string) => new Error(`Tweak ${JSON.stringify(isObject(given) ? (given.name ?? "") : given)}: ${why}`);
    const t = tweakFrom(given);
    if (typeof t === "string") throw wrong(t);
    const is = valueIn(html, t);
    if (is === null)
      throw wrong(
        t.sets.startsWith("--")
          ? `the page gives ${t.sets} no value in a ":root" rule of a <style>.`
          : `the html tag of the page has no ${t.sets}="…".`,
      );
    if ("options" in t) {
      if (!t.options.some((o) => o.value === is))
        throw wrong(`${t.sets} is ${JSON.stringify(is)} in the page, which is none of its options.`);
    } else if ("from" in t) {
      if (!numberIn(is)) throw wrong(`${t.sets} is ${JSON.stringify(is)} in the page, which is no number.`);
    } else if (!isColour(is))
      throw wrong(`${t.sets} is ${JSON.stringify(is)} in the page, which is no colour. One that stands for a colour itself can be set.`);
    return t;
  });
}

/** What the user can set, and what it is now, in words for the agent. */
export const tweaksTold = (html: string, tweaks: readonly Tweak[] = []): string =>
  tweaks.length ? `, tweaks: ${tweaks.map((t) => `${JSON.stringify(t.name)} ${t.sets} = ${valueIn(html, t)}`).join("; ")}` : "";
