// What an agent does on the board, for people to read: "设计 主界面" and not that it called a tool. A change names a page by
// its id; what the page is called stands in the call that made it. Pure.
import { nameOf, shapesIn } from "../../../shared/board-call.ts";
import { boardTool } from "../../../shared/board-tools.ts";
import type { T } from "../../words.ts";

/** What pages are called, by their ids. */
export type Named = Readonly<Record<string, string>>;

/** One call. `pages`: the names of those it is about; one that is not known is left out. */
export interface Drawn {
  does: "design" | "change" | "sketch" | "note" | "tidy" | "look" | "answer";
  pages: string[];
}

const DOES = { design: "设计", change: "修改", look: "查看" } as const;
const ALONE = {
  design: "设计页面",
  change: "修改页面",
  look: "查看白板",
  sketch: "画示意图",
  note: "添加便签",
  tidy: "整理白板",
  answer: "回复评论",
} as const;

const words = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const drawnOf = (input: Record<string, unknown>): Record<string, unknown>[] => {
  const shapes = shapesIn(input);
  return Array.isArray(shapes) ? shapes.filter((s) => typeof s === "object" && s) : [];
};

/** The names after a call that may bring new ones. */
export function withNames(known: Named, tool: string, input: Record<string, unknown>): Named {
  if (boardTool(tool) !== "board_edit") return known;
  const more = drawnOf(input).flatMap((s): [string, string][] => {
    const id = words(s.id);
    const name = id in known ? words(s.text) : s.kind === "page" ? nameOf(s) : "";
    return id && name ? [[id, name]] : [];
  });
  return more.length ? { ...known, ...Object.fromEntries(more) } : known;
}

/** `known`: the names, those of this call among them. Null for any other tool. */
export function drawnBy(tool: string, input: Record<string, unknown>, known: Named): Drawn | null {
  const what = boardTool(tool);
  if (!what) return null;
  const called = (ids: unknown[]) => [...new Set(ids.flatMap((id) => known[words(id)] ?? []))];
  if (what === "board_read") return { does: "look", pages: called([input.page]) };
  if (what === "board_comment") return { does: "answer", pages: [] };
  const shapes = drawnOf(input);
  const made = shapes.filter((s) => words(s.html) || words(s.of));
  if (made.length) return { does: "design", pages: called(made.map((s) => s.id)) };
  const changed = shapes.filter((s) => Array.isArray(s.replace));
  if (changed.length) return { does: "change", pages: called(changed.map((s) => s.id)) };
  if (!shapes.length) return { does: "tidy", pages: [] };
  return { does: shapes.every((s) => s.kind === "note") ? "note" : "sketch", pages: [] };
}

/** In words, and what it was about. */
export function drawnAs({ does, pages }: Drawn, t: T): [verb: string, what: string] {
  return pages.length && does in DOES ? [t(DOES[does as keyof typeof DOES]), pages.join("、")] : [t(ALONE[does]), ""];
}

/** What a fold says of several: the pages that were designed and changed, or else what was done last. */
export function drawnInAll(all: readonly Drawn[], t: T): string {
  const of = (does: Drawn["does"]) => [...new Set(all.filter((d) => d.does === does).flatMap((d) => d.pages))];
  const designed = of("design");
  const changed = of("change").filter((p) => !designed.includes(p));
  const said = [designed.length && `${t("设计")} ${designed.join("、")}`, changed.length && `${t("修改")} ${changed.join("、")}`].filter(
    Boolean,
  );
  const last = all.findLast((d) => d.does !== "look" && d.does !== "answer") ?? all.at(-1);
  return said.join(" · ") || (last ? drawnAs(last, t).join(" ").trim() : "");
}
