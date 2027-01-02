// What an agent leaves the user to set in a page: a colour, a distance, dark or light. The value stands in the HTML of the page and
// nowhere else, as a variable of its style sheet or an attribute of its root, so both always read the same one.
import { type ChildNode, type Declaration, parse } from "postcss";

export interface Option {
  name: string;
  value: string;
}

/** `sets`: a variable of `:root` such as `--accent`, or an attribute of the html tag such as `data-density`. One of `options`, a number
 *  between two others, or else a colour. `was`: what the agent gave it, once the user has set another, by the places where it stands. */
export type Tweak = { name: string; sets: string; was?: Readonly<Record<string, string>> } & (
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

/** Where a value stands. A variable may have several: one for the page as it is, and others for when its html tag has an attribute, as in
 *  `[data-theme="dark"]`. */
export interface Place {
  /** The selector, without what it can be written with or without; "" for an attribute. */
  where: string;
  value: string;
  from: number;
  to: number;
  /** Before and after a value that has no place yet: it gets one with them. */
  around?: readonly [string, string];
  /** How much it counts beside the others; 0 while it does not hold. */
  counts: number;
}

/** The same for a style sheet and for a browser that has read it. */
export const plainSelector = (s: string): string => s.replace(/["'\s]/g, "");

/** How much a rule for the whole page counts in one whose html tag has these attributes; 0 if it does not hold, null for any other rule. */
function countsOf(where: string, has: (name: string) => string | null): number | null {
  const [, root, tests = ""] = /^(:root|html)?((?:\[[\w-]+(?:=[^\]]*)?\])*)$/.exec(where) ?? [];
  if (!root && !tests) return null;
  const all = [...tests.matchAll(/\[([\w-]+)(?:=([^\]]*))?\]/g)];
  const holds = all.every(([, name, value]) => (value === undefined ? has(name!) !== null : has(name!) === value));
  return holds ? 1 + 2 * all.length + (root === ":root" ? 2 : root ? 1 : 0) : 0;
}

/** Where a style sheet gives the variable its value for the whole page; of the same selector the last. */
function placesIn(css: string, name: string, has: (name: string) => string | null): Place[] {
  const all = new Map<string, Place>();
  const look = (nodes: readonly ChildNode[]) => {
    for (const n of nodes) {
      if (n.type === "atrule" && n.name === "layer") look(n.nodes ?? []);
      if (n.type !== "rule") continue;
      for (const where of n.selectors.map(plainSelector)) {
        const counts = countsOf(where, has);
        const said = counts === null ? undefined : n.nodes.findLast((d): d is Declaration => d.type === "decl" && d.prop === name);
        const begins = said?.source?.start?.offset;
        if (counts === null || !said || begins === undefined) continue;
        const value = said.value.trim();
        const from = css.indexOf(value, begins + name.length + 1);
        if (from < 0) continue;
        all.delete(where);
        all.set(where, { where, value, from, to: from + value.length, counts });
      }
    }
  };
  try {
    look(parse(css).nodes);
  } catch {
    return [];
  }
  return [...all.values()];
}

/** Everywhere that the page has it, in the order of the page. */
export function placesOf(html: string, tweak: Tweak): Place[] {
  const { sets } = tweak;
  const root = /<html\b[^>]*>/i.exec(html);
  const attribute = (name: string) => root && new RegExp(`(\\s${name}\\s*=\\s*)("[^"]*"|'[^']*')`, "i").exec(root[0]);
  if (kindOf(sets) === "--") {
    const has = (name: string) => attribute(name)?.[2]?.slice(1, -1) ?? null;
    const all = new Map<string, Place>();
    for (const sheet of html.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)) {
      const begins = sheet.index + sheet[1]!.length;
      for (const at of placesIn(sheet[2]!, sets, has)) {
        all.delete(at.where);
        all.set(at.where, { ...at, from: begins + at.from, to: begins + at.to });
      }
    }
    return [...all.values()];
  }
  if (!root) return [];
  const said = attribute(sets);
  // An attribute that is not there is how a switch is off.
  if (!said) {
    const at = root.index + "<html".length;
    const off: Place = { where: "", value: "off", from: at, to: at, around: [` ${sets}="`, '"'], counts: 1 };
    return "options" in tweak && isSwitch(tweak.options) ? [off] : [];
  }
  const from = root.index + said.index + said[1]!.length + 1;
  const value = said[2]!.slice(1, -1);
  return [{ where: "", value, from, to: from + value.length, counts: 1 }];
}

/** The place that holds now: what is said for the page as it is set counts most, and of the same the last. */
export const placeOf = (html: string, tweak: Tweak): Place | null =>
  placesOf(html, tweak).reduce<Place | null>((best, at) => (at.counts && at.counts >= (best?.counts ?? 0) ? at : best), null);

/** The value it has in this page now; null where the page has no such thing. */
export const valueIn = (html: string, tweak: Tweak): string | null => placeOf(html, tweak)?.value ?? null;

/** The page with another value at one of its places, or at the one that holds. Nothing else in it changes. */
export function withValue(html: string, tweak: Tweak, value: string, where?: string): string {
  const at = where === undefined ? placeOf(html, tweak) : placesOf(html, tweak).find((p) => p.where === where);
  if (!at || ENDS[kindOf(tweak.sets)].test(value)) return html;
  const [before, after] = at.around ?? ["", ""];
  return html.slice(0, at.from) + before + value + after + html.slice(at.to);
}

/** Each place in `html` with another value than it has in `was`. */
export const othersIn = (html: string, was: string, tweaks: readonly Tweak[]): { tweak: Tweak; at: Place }[] =>
  tweaks.flatMap((tweak) => {
    const before = new Map(placesOf(was, tweak).map((p) => [p.where, p.value]));
    return placesOf(html, tweak).flatMap((at) => (before.get(at.where) === at.value ? [] : [{ tweak, at }]));
  });

/** Whether these are the same page but for the values of its tweaks. */
export function sameBut(tweaks: readonly Tweak[], one: string, other: string): boolean {
  if (one === other) return true;
  const plain = (html: string) =>
    tweaks.reduce((is, t) => placesOf(is, t).reduce((now, { where }) => withValue(now, t, "0", where), is), html);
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
    const kept = Object.entries(isObject(was) ? was : {}).filter(
      (w): w is [string, string] => typeof w[1] === "string" && w[1].length <= MOST.value && !ENDS[kindOf(t.sets)].test(w[1]),
    );
    return kept.length ? [{ ...t, was: Object.fromEntries(kept) }] : [t];
  });

/** What keeps this from being a tweak of the page; null if nothing does. */
function wrongIn(html: string, t: Tweak): string | null {
  const is = valueIn(html, t);
  if (is === null)
    return t.sets.startsWith("--")
      ? `the page gives ${t.sets} no value in a ":root" rule of a <style>.`
      : `the html tag of the page has no ${t.sets}="…".`;
  const has = `${t.sets} is ${JSON.stringify(is)} in the page, which is`;
  if ("options" in t) return t.options.some((o) => o.value === is) ? null : `${has} none of its options.`;
  if ("from" in t) return numberIn(is) ? null : `${has} no number.`;
  return isColour(is) ? null : `${has} no colour. One that stands for a colour itself can be set.`;
}

/** Those that an agent gives for this page. One that is wrong is left out, and the page need not be written again for it: `amiss` says
 *  what is wrong with each, in words for the agent. */
export function tweaksFor(html: string, v: unknown): { tweaks: Tweak[]; amiss: string[] } {
  if (!Array.isArray(v) || v.length > MOST.tweaks) return { tweaks: [], amiss: [`"tweaks" has to be a list of ${MOST.tweaks} at most.`] };
  const tweaks: Tweak[] = [];
  const amiss: string[] = [];
  for (const given of v as unknown[]) {
    const t = tweakFrom(given);
    const wrong = typeof t === "string" ? t : wrongIn(html, t);
    if (wrong) amiss.push(`${JSON.stringify(isObject(given) ? (given.name ?? "") : given)}: ${wrong}`);
    else if (typeof t !== "string") tweaks.push(t);
  }
  return { tweaks, amiss };
}

/** What the user can set, and what it is now, in words for the agent. */
export const tweaksTold = (html: string, tweaks: readonly Tweak[] = []): string =>
  tweaks.length
    ? `, tweaks: ${tweaks.map((t) => `${JSON.stringify(t.name)} ${t.sets} = ${valueIn(html, t) ?? "none as the page is set now"}`).join("; ")}`
    : "";
