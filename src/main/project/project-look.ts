// What a project is and how its screens look, for an agent that is to draw another one: the start of its README.md, and what its
// DESIGN.md says, or else the colours, fonts and measures that its style sheets give a name. Told with their values, as a model that
// hears only where they stand does not look.
import fs from "node:fs/promises";
import { type AtRule, type Container, parse, type Rule } from "postcss";
import { placeIn, textOf } from "./files.ts";
import { namesOf } from "./find-files.ts";

/** Characters that are told at most. Each request to the model carries them. */
const MOST = { about: 300, design: 3000, styles: 1500, value: 80 };
/** Style sheets that are read at most, those nearest to the top first, and the longest of them in bytes. */
const SHEETS = 60;
const LARGE = 300_000;
/** Colours that come before all else. */
const MAIN = 24;
/** Fewer names than this are no look. */
const FEW = 3;
/** An agent does not wait longer for it, in ms. */
const PATIENCE = 2000;

const IS_SHEET = /\.(css|pcss|scss|less)$/i;
/** What somebody else wrote, or a program. */
const NOT_OWN = /(^|\/)(node_modules|vendor|dist|build|out|coverage)\/|\.min\.\w+$/i;

async function textIn(project: string, file: string): Promise<string> {
  const place = await placeIn(project, file);
  if ((await fs.stat(place)).size > LARGE) return "";
  return textOf(await fs.readFile(place));
}

/** A part of it up to the end of a line. */
function start(text: string, most: number): string {
  if (text.length <= most) return text;
  const end = text.lastIndexOf("\n", most);
  return `${text.slice(0, end > most / 2 ? end : most)}\n(It goes on in the file.)`;
}

type Named = readonly [name: string, value: string];

/** The custom properties that hold for the whole page as it is at first: not those of a dark look or of a narrow window. */
export function namedIn(css: string): Named[] {
  const found = new Map<string, string>();
  const take = (from: Container) =>
    from.each((n) => {
      if (n.type === "decl" && n.prop.startsWith("--") && !found.has(n.prop) && n.value.length <= MOST.value)
        found.set(n.prop, n.value.replace(/\s+/g, " ").trim());
    });
  const isWhole = (n: Rule | AtRule): boolean =>
    n.type === "rule" ? n.selectors.some((s) => /^(:root|html|body|:host)$/.test(s.trim())) : n.name === "theme";
  const walk = (from: Container) =>
    from.each((n) => {
      if (n.type === "atrule" && n.name === "layer" && n.nodes) walk(n);
      else if ((n.type === "rule" || n.type === "atrule") && n.nodes && isWhole(n)) take(n);
    });
  try {
    walk(parse(css));
  } catch {} // no CSS as a browser knows it: what was found until then
  return [...found];
}

const IS_COLOUR = /^(#[\da-f]{3,8}$|(rgb|hsl|oklch|oklab|lab|lch|hwb|color)a?\()|^(\d+(\.\d+)?)( \d+(\.\d+)?%?){2}$/i;
const isColour = ([, value]: Named): boolean => IS_COLOUR.test(value);

/** What is left out last comes first: the main colours, letters, measures, and then all further colours. */
function byWeight(all: readonly Named[]): Named[] {
  const colours = all.filter(isColour);
  const rest = all.filter((n) => !isColour(n));
  const letters = rest.filter(([name]) => /font|text|letter|leading/.test(name));
  return [...colours.slice(0, MAIN), ...letters, ...rest.filter((n) => !letters.includes(n)), ...colours.slice(MAIN)];
}

/** `sheets`: what each style sheet names, by its path. */
export function toldOfStyles(sheets: ReadonlyMap<string, readonly Named[]>): string {
  const colours = (all: readonly Named[]) => all.filter(isColour).length;
  const own = [...sheets].filter(([, all]) => all.length >= FEW && colours(all)).sort(([, a], [, b]) => colours(b) - colours(a));
  let left = MOST.styles;
  const lines: string[] = [];
  for (const [file, all] of own) {
    const fits: string[] = [];
    for (const [name, value] of byWeight(all)) {
      const one = `${name}: ${value}`;
      left -= one.length + 2;
      if (left < 0) break;
      fits.push(one);
    }
    if (!fits.length) break;
    lines.push(`${file}: ${fits.join("; ")}${fits.length < all.length ? `; and ${all.length - fits.length} more` : ""}`);
  }
  return lines.join("\n");
}

/** The start of a README.md, without pictures, badges and HTML. */
export function aboutIn(readme: string): string {
  const lines = readme.split("\n").filter((l) => !/^\s*(<|\[?!\[)/.test(l));
  return start(
    lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    MOST.about,
  );
}

async function about(project: string): Promise<string> {
  const told = aboutIn(await textIn(project, "README.md").catch(() => ""));
  return told && `What this project is, from its README.md:\n${told}`;
}

async function look(project: string): Promise<string> {
  const design = (await textIn(project, "DESIGN.md").catch(() => "")).trim();
  if (design) return `How the screens of this project look, from its DESIGN.md:\n${start(design, MOST.design)}`;
  const files = (await namesOf(project)).filter((f) => IS_SHEET.test(f) && !NOT_OWN.test(f)).sort((a, b) => a.length - b.length);
  const sheets = new Map<string, Named[]>();
  await Promise.all(files.slice(0, SHEETS).map(async (f) => sheets.set(f, namedIn(await textIn(project, f).catch(() => "")))));
  const told = toldOfStyles(new Map(files.flatMap((f) => (sheets.has(f) ? [[f, sheets.get(f)!]] : []))));
  return told && `How the screens of this project look, from its style sheets:\n${told}`;
}

const inTime = (told: Promise<string>): Promise<string> =>
  Promise.race([told.catch(() => ""), new Promise<string>((r) => setTimeout(r, PATIENCE, "").unref())]);

/** What the project is and how it looks. Empty where nothing says it, or it takes too long. */
export const lookOf = async (project: string): Promise<string> =>
  (await Promise.all([about(project), look(project)].map(inTime))).filter(Boolean).join("\n\n");
