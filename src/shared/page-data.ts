// The data of a page of the board: files of the project that it names, and that are put into it as they are now. So its numbers
// are reckoned in the page from what is in the file, and nobody has typed them. Named in its HTML and nowhere else:
// <script type="application/json" data-file="sales.csv"></script>.

/** A value of a table. A column holds numbers only when each of its values is one. */
export type Cell = string | number | null;

/** What was read of a file. `json`: all of it, for the page. */
export interface Read {
  file: string;
  /** When it was changed last, in ms. */
  at: number;
  json: string;
  /** How many there are, when it is a list. */
  rows: number | null;
  /** The names of the columns, when it is a table. */
  columns: readonly string[];
  /** Its first rows, of a table only. */
  first: readonly Readonly<Record<string, unknown>>[];
  /** Rows with more or fewer cells than the first line has names. */
  uneven: number;
}
/** Why there is nothing of a file: none of that name in the project, too large, not to be read as what it is, of another kind. */
export type Trouble = "gone" | "large" | "broken" | "kind";
export type Source = Read | { file: string; trouble: Trouble };

/** A page needs no more files than this. In MB: what a page can take in a moment. */
export const MOST_FILES = 12;
export const MOST_MB = 5;

const PLACE = /(<script\b[^>]*?\sdata-file\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>)[\s\S]*?(<\/script\s*>)/gi;

/** The files that a page names, each once. */
export const filesOf = (html: string): string[] =>
  html.includes("data-file")
    ? [...new Set([...html.matchAll(PLACE)].map((m) => m[2] ?? m[3] ?? ""))].filter(Boolean).slice(0, MOST_FILES)
    : [];

/** The page with what is in its files; an empty list for one that can't be read. */
export function filled(html: string, sources: readonly Source[]): string {
  const by = new Map(sources.map((s) => [s.file, "json" in s ? s.json : "[]"]));
  // A "<" of the data would be read as HTML.
  return html.replace(PLACE, (_, tag: string, a: string, b: string, end: string) => {
    const json = by.get(a ?? b) ?? "[]";
    return `${tag}${json.replaceAll("<", "\\u003c")}${end}`;
  });
}

const WHY: Record<Trouble, string> = {
  gone: "there is no such file in the folder of this task",
  large: `it is larger than ${MOST_MB} MB`,
  broken: "it can't be read as what its name says",
  kind: "only .csv, .tsv and .json files are read",
};
/** So much of a row is told. */
const MOST_TOLD = 600;

/** What a page gets, in words for the agent. */
export const dataTold = (page: string, sources: readonly Source[]): string =>
  sources
    .map((s) => {
      if ("trouble" in s) return `${page} gets an empty list for ${s.file}: ${WHY[s.trouble]}.`;
      const row = JSON.stringify(s.first[0] ?? null);
      const first = s.first.length ? `, the first: ${row.length > MOST_TOLD ? `${row.slice(0, MOST_TOLD)}…` : row}` : "";
      const uneven = s.uneven ? ` ${s.uneven} of them have more or fewer cells than there are columns.` : "";
      return `${page} gets ${s.file}${s.rows === null ? "" : `, ${s.rows} ${s.columns.length ? "rows" : "items"}`}${first}.${uneven}`;
    })
    .join("\n");
