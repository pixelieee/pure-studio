// What an agent hands to the board in one call, taken as it is meant: the board draws by it, and the conversation tells of it.

type Given = Readonly<Record<string, unknown>>;

const words = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const PLAIN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/** Only a page has HTML, or shows the program of another: it is one also when the agent does not say so. */
const isPage = (v: unknown): v is Given =>
  typeof v === "object" &&
  v !== null &&
  !("kind" in v) &&
  (("html" in v && typeof v.html === "string") || ("of" in v && typeof v.of === "string"));

/** The shapes of a call. A single one that was not put into the list, but beside it, is taken too: a whole page may be in it. */
export function shapesIn(input: Given): unknown {
  const shapes = input.shapes === undefined && (typeof input.kind === "string" || isPage(input)) ? [input] : input.shapes;
  return Array.isArray(shapes) ? shapes.map((s: unknown) => (isPage(s) ? { ...s, kind: "page" } : s)) : shapes;
}

/** Where a title is none of the page: a tip in a drawing, also in one that a script writes. To the end, when it is still being written. */
const ELSEWHERE = /<(script|style|svg)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;

/** What a new page is called: as the agent says, or as its own title does, or else by its id, so that none is without a name. */
export function nameOf(page: Given): string {
  const title = /<title[^>]*>([^<]*)/i.exec(words(page.html).replace(ELSEWHERE, ""))?.[1] ?? "";
  const plain = title.replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => PLAIN[name] ?? "").trim();
  return words(page.text) || (page.of === undefined ? plain : words(page.start)) || words(page.id);
}
