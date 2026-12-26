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
  gear: "M6.900 2h2.200l.4 1.700 1.100.6 1.700-.5 1.100 1.900-1.300 1.200v1.300l1.300 1.200-1.100 1.900-1.700-.5-1.100.6L9.100 14H6.900l-.4-1.700-1.100-.6-1.700.5-1.100-1.900 1.300-1.200V7.900L2.600 6.700l1.100-1.900 1.700.5 1.100-.6zM8 6.100a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800z",
  sliders: "M2.500 5h6M11.500 5h2M10 3.500v3M2.500 11h2M7.500 11h6M6 9.500v3",
  keys: "M3.500 4h9A1.500 1.500 0 0 1 14 5.500v5a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 2 10.500v-5A1.500 1.500 0 0 1 3.500 4zM4.500 6.700h.01M6.800 6.700h.01M9.200 6.700h.01M11.500 6.700h.01M5.500 9.500h5",
  cube: "M8 2l5.200 3v6L8 14l-5.200-3V5zM2.800 5L8 8l5.200-3M8 8v6",
  back: "M9.500 4L5.500 8l4 4",
  find: "M7 2.800a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400zM10.200 10.200l3.300 3.300",
  eye: "M1.800 8S4 3.800 8 3.800 14.200 8 14.200 8 12 12.200 8 12.200 1.800 8 1.800 8zM8 6.100a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800z",
  book: "M3 3.500h4a1.500 1.500 0 0 1 1 .5 1.500 1.500 0 0 1 1-.5h4v8.500H9a1 1 0 0 0-1 1 1 1 0 0 0-1-1H3zM8 4v9",
  hand: "M8 13.500c-2.500 0-4.500-1.800-4.500-4.500V6.500M8 13.500c2.500 0 4.500-1.800 4.500-4.500V5M5.700 7.500V4M8 7.500V2.800M10.300 7.500V4",
  list: "M6 4.500h7M6 8h7M6 11.500h7M3 4.500h.01M3 8h.01M3 11.500h.01",
  bolt: "M8.700 2L4 9h3.500L7 14l5-7H8.500z",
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
