// The pictures of a document, made ready to stand in a file of its own: those of the project, and its diagrams.

import type { Block, Inline } from "../../talk/prose/markdown.ts";
import { pathOf } from "../../talk/prose/near-path.ts";

/** `w` and `h`: in px, as it is drawn. */
export interface Picture {
  url: string;
  w: number;
  h: number;
}
/** By the name that `nameOf` gives. One that can't be drawn is not in it. */
export type Pictures = ReadonlyMap<string, Picture>;

type Near = Inline & { kind: "near" };
type Code = Block & { kind: "code" };

export const nameOf = (part: Near | Code): string => (part.kind === "near" ? `near ${part.href}` : `${part.lang} ${part.text}`);

const inLine = (parts: readonly Inline[]): Near[] =>
  parts.flatMap((p) => ("parts" in p ? inLine(p.parts) : p.kind === "near" && p.picture ? [p] : []));

/** Every picture of the project and every piece of code in it, in their order. */
export const drawnIn = (list: readonly Block[]): (Near | Code)[] => list.flatMap(drawnInOne);

function drawnInOne(b: Block): (Near | Code)[] {
  switch (b.kind) {
    case "p":
    case "h":
      return inLine(b.parts);
    case "list":
      return b.items.flatMap((item) => drawnIn(item.blocks));
    case "quote":
      return drawnIn(b.blocks);
    case "table":
      return [b.head, ...b.rows].flat().flatMap(inLine);
    case "code":
      return [b];
    case "rule":
      return [];
  }
}

/** What draws a diagram: null for code that is none. */
export type Draws = (lang: string, text: string) => Promise<string> | null;

/** `folder`: where the document is in the project. */
export async function picturesOf(list: readonly Block[], project: string, folder: string, draws: Draws): Promise<Pictures> {
  const found = new Map<string, Picture>();
  const load = async (part: Near | Code): Promise<void> => {
    let url: string | null;
    if (part.kind === "code") url = await draws(part.lang, part.text);
    else {
      const file = await window.studio.read(project, pathOf(part.href, folder));
      url = file.kind === "picture" ? file.url : null;
    }
    if (!url) return;
    const image = new Image();
    image.src = url;
    await image.decode();
    found.set(nameOf(part), { url, w: image.naturalWidth || 600, h: image.naturalHeight || 400 });
  };
  // One after the other: Mermaid draws only one at a time. What can't be drawn stays its words or its code.
  for (const part of drawnIn(list)) if (!found.has(nameOf(part))) await load(part).catch(() => {});
  return found;
}
