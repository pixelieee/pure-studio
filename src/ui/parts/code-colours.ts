// The palettes for code: the names that css/colours.css has colours for.
import type { Word } from "../words.ts";

export const PALETTES = ["pure", "github", "one", "catppuccin", "solarized", "mono"] as const;
export type Palette = (typeof PALETTES)[number];

/** What each is called; those of others keep their own names. */
export const CALLED: Record<Palette, string | { word: Word }> = {
  pure: "Pure",
  github: "GitHub",
  one: "One",
  catppuccin: "Catppuccin",
  solarized: "Solarized",
  mono: { word: "黑白" },
};

/** The one with this name; the app's own for a name that is none. */
export const paletteOf = (name: string): Palette => PALETTES.find((p) => p === name) ?? "pure";
