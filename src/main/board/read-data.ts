// Reads the files that a page of the board names (shared/page-data.ts): tables and JSON of the project, nothing else.
import fs from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import { type Cell, MOST_FILES, MOST_MB, type Read, type Source } from "../../shared/page-data.ts";
import { placeIn, textOf } from "../project/files.ts";

/** Rows that are shown of a table. */
const SHOWN = 5;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One that can be reckoned with and comes out as it was written: "007" and a number of 20 digits are names. */
const isNumber = (s: string): boolean => /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s) && s.replace(/\D/g, "").length <= 15;

type Body = Omit<Read, "file" | "at">;

function tableOf(text: string, delimiter: string): Body {
  const { data, meta } = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    delimiter,
    transformHeader: (name) => name.trim(),
  });
  const columns = meta.fields ?? [];
  const numbers = new Set(columns.filter((c) => data.some((r) => r[c]) && data.every((r) => !r[c] || isNumber(r[c].trim()))));
  // What a library adds for cells without a name is no column.
  const uneven = data.filter((r) => Object.keys(r).length !== columns.length).length;
  const cell = (c: string, v: string | undefined): Cell => (!v ? null : numbers.has(c) ? Number(v) : v);
  const rows = data.map((r) => Object.fromEntries(columns.map((c) => [c, cell(c, r[c])])));
  return { json: JSON.stringify(rows), rows: rows.length, columns, first: rows.slice(0, SHOWN), uneven };
}

function jsonOf(text: string): Body {
  const all: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  const first = Array.isArray(all) ? all.slice(0, SHOWN).filter(isObject) : [];
  return {
    json: JSON.stringify(all),
    rows: Array.isArray(all) ? all.length : null,
    columns: [...new Set(first.flatMap(Object.keys))],
    first,
    uneven: 0,
  };
}

/** An empty delimiter: whichever the file has. */
const KINDS: Readonly<Record<string, (text: string) => Body>> = {
  ".csv": (text) => tableOf(text, ""),
  ".tsv": (text) => tableOf(text, "\t"),
  ".json": jsonOf,
};

async function read(project: string, file: string): Promise<Source> {
  const kind = KINDS[path.extname(file).toLowerCase()];
  if (!kind) return { file, trouble: "kind" };
  let found: { bytes: Buffer; at: number };
  try {
    const place = await placeIn(project, file);
    const { size, mtimeMs } = await fs.stat(place);
    if (size > MOST_MB * 1024 * 1024) return { file, trouble: "large" };
    found = { bytes: await fs.readFile(place), at: mtimeMs };
  } catch {
    return { file, trouble: "gone" };
  }
  try {
    return { file, at: found.at, ...kind(textOf(found.bytes)) };
  } catch {
    return { file, trouble: "broken" };
  }
}

/** In the order of `files`, which are paths in the project. */
export async function readData(project: string, files: unknown): Promise<Source[]> {
  if (!Array.isArray(files) || !files.every((f) => typeof f === "string")) throw new Error("expected names of files");
  return Promise.all(files.slice(0, MOST_FILES).map((f) => read(project, f)));
}
