// The icons that only the pane has, beside those of the window (parts/icon-shapes.ts): a grid of 16, the same weight.
import type { ReactNode } from "react";

const PATHS = {
  changes:
    "M4.700 2.500h6.600a2.200 2.200 0 0 1 2.200 2.200v6.600a2.200 2.200 0 0 1-2.200 2.200H4.700a2.200 2.200 0 0 1-2.200-2.200V4.700a2.200 2.200 0 0 1 2.200-2.200zM8 4.900v3.600M6.200 6.700h3.600M6.200 10.900h3.600",
  wide: "M9.700 3H13v3.300M13 3L9.300 6.700M6.300 13H3V9.700M3 13l3.700-3.700",
  narrow: "M9.300 3.400v3.300h3.300M9.300 6.700L13 3M6.700 12.600V9.300H3.400M6.700 9.300L3 13",
} as const;

const WEIGHT = 1.3;

export type PaneIconName = keyof typeof PATHS;

export function PaneIcon({ name, size = 16 }: { name: PaneIconName; size?: number }): ReactNode {
  return (
    <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" strokeWidth={(WEIGHT * 16) / size}>
      <path d={PATHS[name]} />
    </svg>
  );
}
