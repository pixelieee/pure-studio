// A button with a menu above or below it. The browser does the work: `popover` closes it on a click outside or Esc,
// and anchor positioning keeps it beside its button.
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { Icon, type IconName } from "./icons.tsx";

/** Up and down move between the entries, as in any menu. */
export function move(e: KeyboardEvent<HTMLElement>): void {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input")];
  const at = all.indexOf(document.activeElement as HTMLElement);
  all.at((at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1)) % all.length)?.focus();
}

/** `children` draws the entries, only while the menu is open; it gets the call that closes it. */
export function Menu({
  label,
  text,
  icon,
  className = "",
  disabled = false,
  bare = false,
  onOpen,
  children,
}: {
  label: string;
  text?: ReactNode;
  icon?: IconName;
  className?: string;
  disabled?: boolean;
  /** The button is a round one with only its icon. */
  bare?: boolean;
  onOpen?: () => void;
  children: (close: () => void) => ReactNode;
}): ReactNode {
  const id = useId();
  const anchor = `--m${id.replace(/\W/g, "")}`;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${bare ? "round" : "pick"} ${icon === "more" ? "dots" : ""} ${className}`}
        aria-label={label}
        title={label}
        disabled={disabled}
        popoverTarget={id}
        style={{ anchorName: anchor }}
      >
        {icon && <Icon name={icon} size={bare ? 16 : 15} />}
        {text}
        {!bare && <Icon name="down" size={14} />}
      </button>
      <div
        id={id}
        popover="auto"
        role="menu"
        className="menu"
        style={{ positionAnchor: anchor }}
        onKeyDown={move}
        onBeforeToggle={(e) => {
          const opens = e.newState === "open";
          setOpen(opens);
          if (opens) onOpen?.();
        }}
      >
        {open && children(() => document.getElementById(id)?.hidePopover())}
      </div>
    </>
  );
}

/** One entry of a menu; the chosen one carries a mark. */
export function Entry({ name, note, on, pick }: { name: string; note?: string; on: boolean; pick: () => void }): ReactNode {
  return (
    <button type="button" role="menuitemradio" aria-checked={on} className="entry" onClick={pick}>
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
      {on && <Icon name="ok" />}
    </button>
  );
}
