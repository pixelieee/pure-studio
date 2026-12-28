// Dragging a tab along its row: it follows the pointer, and the others make room. Nothing listens until one is pressed.
import { type PointerEvent, type RefObject, useLayoutEffect, useRef, useState } from "react";

/** The tab that is being dragged: how far it is from its place, and the place it would take now. */
interface Held {
  id: string;
  from: number;
  to: number;
  by: number;
  /** The room that it leaves. */
  room: number;
}

/** A press that moves less than this is a click. */
const SLACK = 5;
/** This near to an end of the row, it scrolls on. */
const EDGE = 28;
const SETTLE = { duration: 160, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const tabsIn = (row: HTMLElement) => [...row.children] as HTMLElement[];

/** `ids`: the tabs in their order. `drop`: one was let go at another place. */
export function useRowDrag(row: RefObject<HTMLElement | null>, ids: readonly string[], drop: (id: string, to: number) => void) {
  const [held, setHeld] = useState<Held | null>(null);
  /** Where each tab was last seen, so that it goes to its new place from there. */
  const seen = useRef<{ order: string; at: Map<string, number> }>({ order: "", at: new Map() });
  const order = ids.join("\n");

  useLayoutEffect(() => {
    if (held || !row.current) return;
    const at = new Map(tabsIn(row.current).map((tab, i) => [ids[i]!, tab.offsetLeft]));
    if (seen.current.order !== order && !still())
      tabsIn(row.current).forEach((tab, i) => {
        const before = seen.current.at.get(ids[i]!);
        const by = before === undefined ? 0 : before - at.get(ids[i]!)!;
        if (Math.abs(by) > 1) tab.animate([{ transform: `translateX(${by}px)` }, { transform: "none" }], SETTLE);
      });
    seen.current = { order, at };
  });

  const press = (e: PointerEvent, id: string) => {
    const box = row.current;
    if (e.button !== 0 || !box) return;
    const from = ids.indexOf(id);
    const places = tabsIn(box).map((t) => ({ left: t.offsetLeft, right: t.offsetLeft + t.offsetWidth }));
    const mine = places[from]!;
    const room = mine.right - mine.left + (places.length > 1 ? places[1]!.left - places[0]!.right : 0);
    let began = 0;
    let now: Held | null = null;
    const move = (m: globalThis.PointerEvent) => {
      const edge = box.getBoundingClientRect();
      if (now && m.clientX < edge.left + EDGE) box.scrollLeft -= 8;
      if (now && m.clientX > edge.right - EDGE) box.scrollLeft += 8;
      if (!now && Math.abs(m.clientX - e.clientX) < SLACK) return;
      // From here, not from the press: the row may have brought the tab into sight since.
      if (!now) began = m.clientX + box.scrollLeft;
      const far = m.clientX + box.scrollLeft - began;
      const by = Math.min(places.at(-1)!.right - mine.right, Math.max(places[0]!.left - mine.left, far));
      // It takes the place of another once its edge is past the middle of that one.
      const past = (p: { left: number; right: number }) => (p.left + p.right) / 2;
      const right = places.findLastIndex((p, i) => i > from && mine.right + by > past(p));
      const left = places.findIndex((p, i) => i < from && mine.left + by < past(p));
      now = { id, from, to: right >= 0 ? right : left >= 0 ? left : from, by, room };
      setHeld(now);
    };
    const end = (to: number | null) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", cancel);
      removeEventListener("keydown", key, true);
      if (!now) return;
      const last = now;
      seen.current = { order: "", at: new Map(ids.map((k, i) => [k, places[i]!.left + shift(last, k, i)])) };
      if (to !== null && to !== from) drop(id, to);
      setHeld(null);
    };
    const up = () => end(now?.to ?? null);
    const cancel = () => end(null);
    const key = (k: KeyboardEvent) => {
      if (k.key !== "Escape" || !now) return;
      k.preventDefault();
      k.stopPropagation();
      cancel();
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    addEventListener("keydown", key, true);
  };
  return { held, press, shift: (id: string, i: number) => (held ? shift(held, id, i) : 0) };
}

/** How far a tab stands from its place while another one, or it, is dragged. */
function shift({ id: mine, from, to, by, room }: Held, id: string, i: number): number {
  if (id === mine) return by;
  if (i > from && i <= to) return -room;
  return i < from && i >= to ? room : 0;
}
