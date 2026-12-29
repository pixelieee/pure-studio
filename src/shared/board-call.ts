// What an agent hands to the board in one call, taken as it is meant: the board draws by it, and the conversation tells of it.

type Given = Readonly<Record<string, unknown>>;

const words = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const PLAIN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/** The shapes of a call. A single one that was not put into the list, but beside it, is taken too: a whole page may be in it. */
export function shapesIn(input: Given): unknown {
  return input.shapes === undefined && (typeof input.html === "string" || typeof input.kind === "string") ? [input] : input.shapes;
}

/** What a new page is called: as the agent says, or as its own title does, or else by its id, so that none is without a name. */
export function nameOf(page: Given): string {
  const title = /<title[^>]*>([^<]*)/i.exec(words(page.html))?.[1] ?? "";
  const plain = title.replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => PLAIN[name] ?? "").trim();
  return words(page.text) || (page.of === undefined ? plain : words(page.start)) || words(page.id);
}
