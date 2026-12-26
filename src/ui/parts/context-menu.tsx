// The menu of a right click on something of ours: a task, a project. One menu for the window, drawn where the click
// was, or under the button that opens it as well. Text and pictures have the system's own menu (src/main/text-menu.ts).
import { type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Icon, type IconName } from "./icons.tsx";
import { move } from "./menu.tsx";

/** An entry, or null for a line between groups. */
export type Action = { name: string; icon?: IconName; pick: () => void } | null;

interface Opened {
  x: number;
  y: number;
  /** Where it ends when there is no room below `y`. */
  up: number;
  by: Element;
  actions: Action[];
}

let opened: Opened | null = null;
const listeners = new Set<() => void>();
const set = (next: Opened | null) => {
  opened = next;
  for (const l of listeners) l();
};

/** The button whose menu the last press closed: the click that follows must not open it again. */
let closing: Element | null = null;

/** Open the menu at a right click; from the keyboard or a button, at the thing itself. */
export function openMenu(e: MouseEvent<HTMLElement>, actions: Action[]): void {
  e.preventDefault();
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
            {a.icon && <Icon name={a.icon} size={15} />}
            {a.name}
          </button>
        ) : (
          <hr key={`line${i}`} />
        ),
      )}
    </div>
  );
}
