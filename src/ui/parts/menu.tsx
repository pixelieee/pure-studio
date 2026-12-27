// A button with a menu above or below it. The browser does the work: `popover` closes it on a click outside or Esc,
// and anchor positioning keeps it beside its button. An entry may open a second menu at its side.
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "./icons.tsx";

/** Up and down move between the entries, as in any menu. Those of a second menu are not among them. */
export function move(e: KeyboardEvent<HTMLElement>): void {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const menu = e.currentTarget;
  const all = [...menu.querySelectorAll<HTMLElement>("button:not(:disabled), input")].filter((b) => b.closest("[popover]") === menu);
  const at = all.indexOf(document.activeElement as HTMLElement);
  all.at((at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1)) % all.length)?.focus();
}

const useAnchor = (): { id: string; anchor: string } => {
  const id = useId();
  return { id, anchor: `--m${id.replace(/\W/g, "")}` };
};
const closeMenu = (id: string): void => document.getElementById(id)?.hidePopover();

/**
 * `children` draws the entries, only while the menu is open; it gets the call that closes it. A field among
 * them has the focus when it opens.
 */
export function Menu({
  label,
  text,
  icon,
  className = "",
  disabled = false,
  bare = false,
  onOpen,
  onClose,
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
  onClose?: () => void;
  children: (close: () => void) => ReactNode;
}): ReactNode {
  const { id, anchor } = useAnchor();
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
          if (e.target !== e.currentTarget) return; // a second menu in this one
          const opens = e.newState === "open";
          setOpen(opens);
          (opens ? onOpen : onClose)?.();
        }}
        onToggle={(e) => {
          // Only what is to be seen can take the focus, and before this it is not.
          if (e.target === e.currentTarget && e.newState === "open" && !e.currentTarget.contains(document.activeElement))
            e.currentTarget.querySelector<HTMLElement>("input[type=text]")?.focus();
        }}
      >
        {open && children(() => closeMenu(id))}
      </div>
    </>
  );
}

/** What an entry looks like: its icon, its name, and quiet at the right what else there is to say. */
function Row({
  name,
  icon,
  note,
  also,
  on,
  leads,
}: {
  name: ReactNode;
  icon?: IconName;
  note?: string;
  also?: ReactNode;
  on?: boolean | undefined;
  leads?: boolean;
}): ReactNode {
  return (
    <>
      {icon && <Icon name={icon} size={15} />}
      <span className="says">
        {name}
        {note && <small>{note}</small>}
      </span>
      {also && <span className="also">{also}</span>}
      {on && <Icon name="ok" size={15} />}
      {leads && <Icon name="next" size={15} />}
    </>
  );
}

/**
 * One entry of a menu. With `on` it is one of several choices, or a switch, and the chosen one carries a mark. `also`: its
 * keys, or its value; `off`: it can't be done now, and why where a word says it. `tip` says more to who asks for it, `note` always.
 * `next`: Enter takes it, from the field above. `near`: the pointer or the focus came to it.
 */
export function Entry({
  name,
  icon,
  note,
  also,
  tip,
  on,
  off = false,
  next = false,
  near,
  pick,
}: {
  name: ReactNode;
  icon?: IconName;
  note?: string;
  also?: ReactNode;
  tip?: string;
  on?: boolean;
  off?: string | boolean;
  next?: boolean;
  near?: (() => void) | undefined;
  pick: () => void;
}): ReactNode {
  return (
    <button
      type="button"
      {...(on === undefined ? { role: "menuitem" } : { role: "menuitemradio", "aria-checked": on })}
      className={next ? "entry next" : "entry"}
      onPointerEnter={near}
      onFocus={near}
      title={tip}
      disabled={!!off}
      onClick={pick}
    >
      <Row name={name} {...(icon && { icon })} {...(note && { note })} also={typeof off === "string" ? off : also} on={on} />
    </button>
  );
}

/** How long the pointer has to stay, and may be gone, before a second menu opens or closes; in ms. */
const ENTER = 90;
const LEAVE = 220;

/**
 * An entry with a menu at its side: by the pointer, by a click or by →. ← and Esc lead back. With `pick` a click does that
 * instead, and `on` marks the entry as the chosen one. `label` names the menu at the side.
 */
export function More({
  name,
  label,
  icon,
  tip,
  on,
  pick,
  wide = false,
  children,
}: {
  name: ReactNode;
  label: string;
  icon?: IconName;
  tip?: string;
  on?: boolean;
  pick?: () => void;
  wide?: boolean;
  children: ReactNode;
}): ReactNode {
  const { id, anchor } = useAnchor();
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const soon = (on: boolean) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => side.current?.togglePopover(on), on ? ENTER : LEAVE);
  };
  const enter = () => {
    side.current?.togglePopover(true);
    // Its entries are drawn by the time of the next frame.
    requestAnimationFrame(() =>
      side.current?.querySelector<HTMLElement>("input, [aria-checked=true], button:not(:disabled)")?.focus({ preventScroll: true }),
    );
  };
  return (
    <div onPointerEnter={() => soon(true)} onPointerLeave={() => soon(false)}>
      <button
        ref={row}
        type="button"
        {...(on === undefined ? { role: "menuitem" } : { role: "menuitemradio", "aria-checked": on })}
        title={tip}
        aria-haspopup="menu"
        aria-expanded={open}
        className="entry"
        style={{ anchorName: anchor }}
        onClick={pick ?? enter}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight") return;
          e.preventDefault();
          enter();
        }}
      >
        <Row name={name} {...(icon && { icon })} on={on} leads />
      </button>
      <div
        id={id}
        ref={side}
        popover="auto"
        role="menu"
        aria-label={label}
        className={wide ? "menu beyond long-list" : "menu beyond"}
        style={{ positionAnchor: anchor }}
        onKeyDown={(e) => {
          move(e);
          // In a field with words ← goes through them.
          if (e.key === "ArrowLeft" && !(e.target instanceof HTMLInputElement && e.target.value)) {
            e.preventDefault();
            row.current?.focus();
            side.current?.hidePopover();
          }
          e.stopPropagation();
        }}
        onBeforeToggle={(e) => {
          e.stopPropagation();
          setOpen(e.newState === "open");
        }}
      >
        {open && children}
      </div>
    </div>
  );
}
