// The language every component writes in.
import { createContext, useContext } from "react";
import { type T, translator } from "./words.ts";

export interface Words {
  t: T;
  lang: "zh" | "en";
}
export const WordsContext = createContext<Words>({ t: translator("zh"), lang: "zh" });
export const useWords = (): Words => useContext(WordsContext);
