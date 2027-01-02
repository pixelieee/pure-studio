// The menu of a right click on something of ours: a task, a project. One menu for the window, drawn where the click
// was, or under the button that opens it as well. Text and pictures have the system's own menu (src/main/system/context-menu.ts).
import { type KeyboardEvent, type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { IconName } from "./icons.tsx";
import { Entry, move } from "./menu.tsx";
import { chordIn, textOf } from "./press.ts";

/** An entry, or null for a line between groups. `on`: it is one of several choices, and whether it is the chosen one. `off`: why it can't be done now. While the menu is open its keys act on what it is for. */
export type Action = { name: string; icon?: IconName; keys?: string; on?: boolean; off?: string | false; pick: () => void } | null;

interface Opened {
  x: number;
  y: number;
  /** Where it ends when there is no room below `y`. */
  up: number;
  by: Element;
  actions: () => Action[];
}

let opened: Opened | null = null;
const listeners = new Set<() => void>();
const set = (next: Opened | null) => {
  opened = next;
  for (const l of listeners) l();
};

/** The button whose menu the last press closed: the click that follows must not open it again. */
let closing: Element | null = null;

/**
 * Open the menu at a right click; from the keyboard or a button, at the thing itself. Entries that depend on what
 * goes on come as a function: it is asked again whenever the window is drawn, so an open menu tells what can be done now.
 */
export function openMenu(e: MouseEvent<HTMLElement>, entries: Action[] | (() => Action[])): void {
  e.preventDefault();
  const actions = typeof entries === "function" ? entries : () => entries;
  const by = e.currentTarget;
  const box = by.getBoundingClientRect();
  if (e.type === "contextmenu") {
    const y = e.clientY || box.bottom;
    set({ x: e.clientX || box.left + 40, y, up: y, by, actions });
  } else if (closing !== by) set({ x: box.left, y: box.bottom + 4, up: box.top - 4, by, actions });
}

export function ContextMenu(): ReactNode {
  const menu = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => opened,
  );
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const press = (e: PointerEvent) => {
      closing = opened?.by.contains(e.target as Node) ? opened.by : null;
    };
    addEventListener("pointerdown", press, true);
    return () => removeEventListener("pointerdown", press, true);
  }, []);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || !menu) return;
    box.showPopover();
    // It stays inside the window: up from the click where there is no room below it.
    const { offsetWidth: w, offsetHeight: h } = box;
    box.style.left = `${Math.min(menu.x, innerWidth - w - 8)}px`;
    box.style.top = `${menu.y + h + 8 > innerHeight ? Math.max(8, menu.up - h) : menu.y}px`;
    box.focus();
    // What the menu is for stays lit under it.
    menu.by.toggleAttribute("data-menu", true);
    return () => void menu.by.removeAttribute("data-menu");
  }, [menu]);
  if (!menu) return null;
  const actions = menu.actions();
  const take = (pick: () => void) => {
    set(null);
    pick();
  };
  const key = (e: KeyboardEvent<HTMLElement>) => {
    const hit = actions.find((a) => a?.keys && a.keys === chordIn(e.nativeEvent));
    if (!hit) return move(e);
    e.preventDefault();
    if (!hit.off) take(hit.pick);
  };
  return (
    <div
      ref={ref}
      popover="auto"
      role="menu"
      tabIndex={-1}
      className="menu context"
      onKeyDown={key}
      onContextMenu={(e) => e.preventDefault()}
      onToggle={(e) => e.newState === "closed" && set(null)}
    >
      {actions.map((a, i) =>
        a ? (
          <Entry
            key={a.name}
            name={a.name}
            {...(a.icon && { icon: a.icon })}
            also={a.keys && textOf(a.keys)}
            on={a.on}
            off={a.off || false}
            pick={() => take(a.pick)}
          />
        ) : (
          <hr key={`line${i}`} />
        ),
      )}
    </div>
  );
}
