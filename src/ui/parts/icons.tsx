// The icons, in the colour of the text around them. Their lines have one weight at every size.
import { type MouseEvent, type ReactNode, useRef } from "react";
import { SHAPES } from "./icon-shapes.ts";

/** In pixels, whatever the size of the icon. */
const WEIGHT = 1.3;

export type IconName = keyof typeof SHAPES;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }): ReactNode {
  return (
    <svg
      className="icon"
      data-icon={name}
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      strokeWidth={(WEIGHT * 24) / size}
    >
      <path d={SHAPES[name]} pathLength={name === "ok" ? 1 : undefined} />
    </svg>
  );
}

/** An icon that gives way to another: the new one comes in where the old one was. */
export function Swap({ name, size }: { name: IconName; size?: number }): ReactNode {
  const was = useRef({ name, moved: false });
  if (was.current.name !== name) was.current = { name, moved: true };
  return (
    <span key={name} className={was.current.moved ? "swap in" : "swap"}>
      <Icon name={name} size={size} />
    </span>
  );
}

/** A round button that is only an icon; its label is its tooltip too. */
export function IconButton({
  name,
  label,
  onClick,
  size,
  className = "",
  off = false,
  id,
}: {
  name: IconName;
  label: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  size?: number;
  className?: string;
  /** There is nothing to do with it now. */
  off?: boolean;
  id?: string;
}): ReactNode {
  return (
    <button type="button" id={id} className={`round ${className}`} aria-label={label} title={label} disabled={off} onClick={onClick}>
      <Swap name={name} size={size} />
    </button>
  );
}

export const Spinner = ({ label }: { label?: string }): ReactNode => (
  <span className="spin" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />
);

/** Something is being written: a pen that goes along its line. */
export const Scribe = (): ReactNode => (
  <span className="scribe" aria-hidden="true">
    <Icon name="pen" size={13} />
  </span>
);

/** Something goes on: four dots that light up in turn. */
export const Beat = ({ label }: { label?: string }): ReactNode => (
  <span className="beat" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
    <i />
    <i />
    <i />
    <i />
  </span>
);
