// What is in the files that pages of the board name (shared/page-data.ts), as it was read last: each page is drawn and run with it.
import { useEffect, useSyncExternalStore } from "react";
import type { Board } from "../../../shared/board.ts";
import { filesOf, filled, type Source } from "../../../shared/page-data.ts";
import { atHand, state } from "../../state/state.ts";

/** `is`: what was read, and still the one before while it is read again. */
interface Known {
  reads: Promise<Source> | null;
  is?: Source;
}
/** By the project and the name of the file. */
const known = new Map<string, Known>();
/** What is kept: of files that no page names any more there is no need. */
const KEPT = 24;

const listeners = new Set<() => void>();
const subscribe = (f: () => void): (() => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

const projectNow = (): string => atHand(state)?.project ?? "";
const keyOf = (file: string): string => `${projectNow()}\n${file}`;

/** Read these files; `anew`: also those that are known. One that is being read is not read twice. */
function read(files: readonly string[], anew: boolean): Promise<Source[]> {
  const project = projectNow();
  const due = files.filter((f) => {
    const k = known.get(keyOf(f));
    return !k || (anew && !k.reads);
  });
  if (due.length) {
    const all = window.studio.readData(project, due).catch(() => []);
    for (const [i, file] of due.entries()) {
      const key = keyOf(file);
      const reads = all.then((is) => is[i] ?? ({ file, trouble: "gone" } as const));
      const before = known.get(key)?.is;
      // The one that was read last is the last to go.
      known.delete(key);
      known.set(key, { reads, ...(before && { is: before }) });
      void reads.then((is) => {
        known.set(key, { reads: null, is });
        for (const f of listeners) f();
      });
    }
    while (known.size > KEPT) known.delete(known.keys().next().value!);
  }
  return Promise.all(files.map((f) => known.get(keyOf(f))?.reads ?? known.get(keyOf(f))?.is ?? { file: f, trouble: "gone" as const }));
}

export const isRead = (html: string): boolean => filesOf(html).every((f) => known.get(keyOf(f))?.is);

/** The page with its data in it. */
export async function withData(html: string, anew = false): Promise<string> {
  const files = filesOf(html);
  return files.length ? filled(html, await read(files, anew)) : html;
}

/** Which data a page is drawn with: another text for another state of its files, and "" for a page without any. */
export const stampOf = (html: string): string =>
  filesOf(html)
    .map((f) => {
      const is = known.get(keyOf(f))?.is;
      return `${f} ${!is ? "" : "trouble" in is ? is.trouble : `${is.at} ${is.json.length}`}`;
    })
    .join("\n");

/** The same, for what has to be drawn anew with it. */
export const useStamp = (html: string): string => useSyncExternalStore(subscribe, () => stampOf(html));

/** What was read for a page; undefined until all of it was. */
export function useSources(html: string): readonly Source[] | undefined {
  useStamp(html);
  const all = filesOf(html).map((f) => known.get(keyOf(f))?.is);
  return all.every((s) => s !== undefined) ? all : undefined;
}

/** Reads the files of these pages again when they come into view, and when `turn` is another one: the agent may have changed them. */
export function useFresh(pages: Board, turn: unknown): void {
  const files = [...new Set(pages.flatMap((s) => (s.kind === "page" ? filesOf(s.html) : [])))].join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `turn` is what it waits for
  useEffect(() => {
    if (files) void read(files.split("\n"), true);
  }, [files, turn]);
}
