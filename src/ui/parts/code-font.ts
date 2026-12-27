// The font of code and terminals: which of the usual ones this computer has, and the one that is drawn with.
import type { CSSProperties } from "react";

/** Fonts that people write code in, by the names they are installed under. */
const KNOWN = [
  "Cascadia Code",
  "Consolas",
  "Fira Code",
  "Hack",
  "IBM Plex Mono",
  "Iosevka",
  "JetBrains Mono",
  "Maple Mono",
  "Menlo",
  "Monaco",
  "Sarasa Mono SC",
  "SF Mono",
  "Source Code Pro",
  "Ubuntu Mono",
];

/** These are drawn differently in every font, and in no two fonts of the system alike. */
const PROBE = "mmWil10@#编";

let found: string[] | undefined;

/** Those of the known fonts that are installed. A font that is missing is drawn, and so measured, as the one after it. */
export function codeFonts(): string[] {
  if (found) return found;
  const ruler = document.createElement("canvas").getContext("2d")!;
  const wide = (font: string): number => {
    ruler.font = `72px ${font}`;
    return ruler.measureText(PROBE).width;
  };
  const without = { serif: wide("serif"), "sans-serif": wide("sans-serif") };
  found = KNOWN.filter((name) => Object.entries(without).every(([other, width]) => wide(`"${name}", ${other}`) !== width));
  return found;
}

/** To draw a text with one of the fonts; "" is the app's own. */
export const familyOf = (name: string): { fontFamily: string } => ({
  fontFamily: `${JSON.stringify(name || "Geist Mono")}, var(--mono)`,
});

/** The same for whatever is drawn as code inside an element. */
export const drawnWith = (name: string): CSSProperties =>
  ({ "--mono": `${JSON.stringify(name || "Geist Mono")}, ${codeFamily()}` }) as CSSProperties;

/** Draw code with this font from now on; "" is the app's own. What the font lacks comes from the usual ones. */
export function drawCodeWith(name: string): void {
  const root = document.documentElement;
  if (name) root.style.setProperty("--code", JSON.stringify(name));
  else root.style.removeProperty("--code");
}

/** The fonts for code, as they are now, the first one first. */
export const codeFamily = (): string => getComputedStyle(document.documentElement).getPropertyValue("--mono").trim();
