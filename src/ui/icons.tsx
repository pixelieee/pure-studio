// The icons, 16 by 16, drawn in the colour of the text around them.
import type { ReactNode } from "react";

const PATHS = {
  side: "M4.200 2.800h7.600A2.200 2.200 0 0 1 14 5v6a2.200 2.200 0 0 1-2.200 2.200H4.200A2.200 2.200 0 0 1 2 11V5a2.200 2.200 0 0 1 2.200-2.200zM6.200 2.800v10.400",
  right:
    "M4.200 2.800h7.600A2.200 2.200 0 0 1 14 5v6a2.200 2.200 0 0 1-2.200 2.200H4.200A2.200 2.200 0 0 1 2 11V5a2.200 2.200 0 0 1 2.200-2.200zM9.800 2.800v10.400",
  plus: "M8 3.500v9M3.500 8h9",
  down: "M5 6.500l3 3 3-3",
  next: "M6.500 5l3 3-3 3",
  x: "M4 4l8 8M12 4l-8 8",
  up: "M8 12.500v-9M4.200 7.300L8 3.500l3.800 3.800",
  ok: "M3.500 8.500l3 3 6-7",
  folder: "M2 12V4.500A1 1 0 0 1 3 3.500h3l1.500 1.700H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z",
  copy: "M7.300 5.500h4.400a1.800 1.800 0 0 1 1.800 1.800v4.400a1.800 1.800 0 0 1-1.800 1.800H7.300a1.800 1.800 0 0 1-1.800-1.800V7.300a1.800 1.800 0 0 1 1.800-1.800zM10.500 5.500V4A1.500 1.500 0 0 0 9 2.500H4A1.500 1.500 0 0 0 2.500 4v5A1.500 1.500 0 0 0 4 10.500h1.500",
  term: "M4.200 2.800h7.600A2.200 2.200 0 0 1 14 5v6a2.200 2.200 0 0 1-2.200 2.200H4.200A2.200 2.200 0 0 1 2 11V5a2.200 2.200 0 0 1 2.200-2.200zM5 6.300L6.800 8 5 9.700M8.500 10h2.500",
  pen: "M3 13l.6-2.700L10.800 3a1.500 1.500 0 0 1 2.200 2.200L5.700 12.400z",
  ask: "M8 2.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM6.500 6.500a1.500 1.500 0 1 1 2.200 1.300c-.5.300-.7.600-.7 1.200M8 11h.01",
  gear: "M3 4.500h5M11 4.500h2M3 11.500h2M8 11.500h5M9.500 3a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM6.500 10a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }): ReactNode {
  return (
    <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 16 16">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** A round button that is only an icon; its label is its tooltip too. */
export function IconButton({
  name,
  label,
  onClick,
  size,
  className = "",
}: {
  name: IconName;
  label: string;
  onClick: () => void;
  size?: number;
  className?: string;
}): ReactNode {
  return (
    <button type="button" className={`round ${className}`} aria-label={label} title={label} onClick={onClick}>
      <Icon name={name} size={size} />
    </button>
  );
}

export const Spinner = ({ label }: { label?: string }): ReactNode => (
  <span className="spin" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />
);
