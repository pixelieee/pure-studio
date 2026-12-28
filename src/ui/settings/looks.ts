// The languages and the looks there are to choose from.
import type { Lang, Theme } from "../../shared/bridge.ts";
import type { Word } from "../words.ts";

export const THEMES: [Theme, Word][] = [
  ["system", "跟随系统"],
  ["light", "浅色"],
  ["dark", "深色"],
];

/** A language is named in itself, so whoever needs it can find it. */
export const LANGS: [Lang, string][] = [
  ["system", "跟随系统"],
  ["zh", "中文"],
  ["en", "English"],
];
