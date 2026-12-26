// The menu of a right click on something of ours: a task, a project. One menu for the window, drawn where the click
// was. Text and pictures have the system's own menu (src/main/text-menu.ts).
import { type MouseEvent, type ReactNode, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Icon, type IconName } from "./icons.tsx";
import { move } from "./menu.tsx";

/** An entry, or null for a line between groups. */
export type Action = { name: string; icon: IconName; pick: () => void } | null;

interface Opened {
  x: number;
  y: number;
  actions: Action[];
}

let opened: Opened | null = null;
const listeners = new Set<() => void>();
const set = (next: Opened | null) => {
  opened = next;
  for (const l of listeners) l();
};

/** Open the menu at a click; from the keyboard, at the thing itself. */
export function openMenu(e: MouseEvent<HTMLElement>, actions: Action[]): void {
  e.preventDefault();
  const box = e.currentTarget.getBoundingClientRect();
  set({ x: e.clientX || box.left + 40, y: e.clientY || box.bottom, actions });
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
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || !menu) return;
    box.showPopover();
    // It stays inside the window: up from the click where there is no room below it.
    const { offsetWidth: w, offsetHeight: h } = box;
    box.style.left = `${Math.min(menu.x, innerWidth - w - 8)}px`;
    box.style.top = `${menu.y + h + 8 > innerHeight ? Math.max(8, menu.y - h) : menu.y}px`;
    box.focus();
  }, [menu]);
  if (!menu) return null;
  return (
    <div
      ref={ref}
      popover="auto"
      role="menu"
      tabIndex={-1}
      className="menu context"
      onKeyDown={move}
      onContextMenu={(e) => e.preventDefault()}
      onToggle={(e) => e.newState === "closed" && set(null)}
    >
      {menu.actions.map((a, i) =>
        a ? (
          <button
            key={a.name}
            type="button"
            role="menuitem"
            className="entry"
            onClick={() => {
              set(null);
              a.pick();
            }}
          >
            <Icon name={a.icon} size={15} />
            {a.name}
          </button>
        ) : (
          <hr key={`line${i}`} />
        ),
      )}
    </div>
  );
}
