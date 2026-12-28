// What a tab of the pane, or a conversation, keeps while nothing of it is drawn, as the pane is closed or something else
// is in front: how far its lists were scrolled, and what was folded or chosen in it.
import { type RefObject, type UIEvent, useLayoutEffect, useRef, useState } from "react";

/** More things than this are not kept; the one that was used longest ago goes first. */
const MOST = 500;
const kept = new Map<string, unknown>();

function keep(key: string, value: unknown): void {
  kept.delete(key);
  kept.set(key, value);
  if (kept.size > MOST) kept.delete(kept.keys().next().value!);
}

/** As `useState`, for something that is as it was left when it is drawn again. `key` names it in the whole window. */
export function useKept<T>(key: string, first: T): [T, (value: T) => void] {
  const [value, setValue] = useState(() => (kept.has(key) ? (kept.get(key) as T) : first));
  const set = (next: T) => {
    keep(key, next);
    setValue(next);
  };
  return [value, set];
}

/** What stands at the top of a list: which of its rows, its name if it has one, and how many px of it are above. */
interface Spot {
  row: number;
  name: string;
  past: number;
}
/** The spot of each list of a tab, by its class names. */
type Place = Record<string, Spot>;

const placeOf = (tab: string): Place => (kept.get(`place ${tab}`) as Place | undefined) ?? {};

/** The next time the tab is drawn anew, it shows what it is asked to show, not where it was left. */
export const forgetPlace = (tab: string): boolean => kept.delete(`place ${tab}`);

/** Whether it was left at a place that is kept. */
export const hasPlace = (tab: string): boolean => kept.has(`place ${tab}`);

const topOf = (e: Element): number => e.getBoundingClientRect().top;

/** The rows of a list: those with a name (`data-path`), however deep they are, or else its children. */
function rowsOf(list: Element): ArrayLike<Element> {
  const named = list.querySelectorAll("[data-path]");
  return named.length ? named : list.children;
}

/** One with a name is found by it, as others may have come above it; if it is gone, what stands in its place. */
const rowAt = (list: Element, { row, name }: Spot): Element | undefined =>
  (name && list.querySelector(`[data-path="${CSS.escape(name)}"]`)) || rowsOf(list)[row];

function spotOf(list: Element): Spot {
  const top = topOf(list);
  const rows = rowsOf(list);
  // The last one that begins at the top or above it. There may be thousands.
  let [low, high] = [0, rows.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (topOf(rows[middle]!) <= top) low = middle;
    else high = middle - 1;
  }
  const it = rows[low];
  return { row: low, name: it?.getAttribute("data-path") ?? "", past: it ? top - topOf(it) : 0 };
}

/** Go to a spot, or as near as one gets for now. Whether it is reached. */
function goTo(list: Element, spot: Spot): boolean {
  const it = rowAt(list, spot);
  if (!it) return false;
  const { past } = spot;
  // What is out of sight may not have its full height yet (content-visibility): it has it once it is seen.
  const whole = it.getBoundingClientRect().height >= past;
  list.scrollTop += topOf(it) - topOf(list) + (whole ? past : 0);
  return whole && Math.abs(topOf(list) - topOf(it) - past) < 1;
}

/** Brings a list that is drawn while its tab is in front, as another one was there, back to where it was left. */
export function comeBack(list: HTMLElement, tab: string): void {
  const spot = placeOf(tab)[list.className];
  if (spot) goTo(list, spot);
}

/** What the user does to go somewhere by himself. */
const MOVES = ["wheel", "pointerdown", "keydown"] as const;

/**
 * Brings the lists in `box` back to where they were left, once it is drawn anew and in front (`on`). They fill bit by bit,
 * so it goes on until each of them is there, or until the user moves. `tab` names the tab in the whole window. What it
 * returns is to hear of every scrolling in the box, and says whether that list is still on its way back.
 */
export function usePlace(box: RefObject<HTMLElement | null>, tab: string, on: boolean): (e: UIEvent) => boolean {
  const back = useRef<Place | null>(null);
  const begun = useRef(false);
  useLayoutEffect(() => {
    if (!on || (begun.current && !back.current)) return;
    begun.current = true;
    const left = { ...placeOf(tab) };
    back.current = left;
    const sheet = box.current!;
    const seen = new WeakSet<Element>();
    const go = () => {
      for (const list of sheet.querySelectorAll(".scroll")) {
        const spot = left[list.className];
        if (!spot) continue;
        if (goTo(list, spot)) delete left[list.className];
        const it = rowAt(list, spot);
        if (!it || seen.has(it)) continue;
        seen.add(it);
        grows.observe(it);
      }
      if (!Object.keys(left).length) end();
    };
    const fills = new MutationObserver(go);
    const grows = new ResizeObserver(go);
    const quit = () => {
      fills.disconnect();
      grows.disconnect();
      for (const move of MOVES) sheet.removeEventListener(move, taken, true);
    };
    const end = () => {
      back.current = null;
      quit();
    };
    /** The user goes nowhere in a list that is out of sight: that one still comes back when it is shown. */
    const taken = () => {
      const unseen = new Set([...sheet.querySelectorAll(".scroll")].filter((l) => !l.checkVisibility()).map((l) => l.className));
      for (const name of Object.keys(left)) if (!unseen.has(name)) delete left[name];
      if (!Object.keys(left).length) end();
    };
    fills.observe(sheet, { childList: true, subtree: true });
    for (const move of MOVES) sheet.addEventListener(move, taken, true);
    go();
    return quit;
  }, [box, tab, on]);
  return (e) => {
    const list = e.target as HTMLElement;
    // One that is still on its way back stands somewhere else for now.
    if (back.current?.[list.className]) return true;
    if (!list.classList.contains("scroll")) return false;
    keep(`place ${tab}`, { ...placeOf(tab), [list.className]: spotOf(list) });
    return false;
  };
}
