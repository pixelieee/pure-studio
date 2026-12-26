// The icons that only the pane has, beside those of the window (parts/icon-shapes.ts): a grid of 16, the same weight.
import type { ReactNode } from "react";

const PATHS = {
  changes:
    "M4.700 2.500h6.600a2.200 2.200 0 0 1 2.200 2.200v6.600a2.200 2.200 0 0 1-2.200 2.200H4.700a2.200 2.200 0 0 1-2.200-2.200V4.700a2.200 2.200 0 0 1 2.200-2.200zM8 4.900v3.600M6.200 6.700h3.600M6.200 10.900h3.600",
  wide: "M9.700 3H13v3.300M13 3L9.300 6.700M6.300 13H3V9.700M3 13l3.700-3.700",
  overview:
    "M4.700 2.500h6.600a2.200 2.200 0 0 1 2.200 2.200v6.600a2.200 2.200 0 0 1-2.200 2.200H4.700a2.200 2.200 0 0 1-2.200-2.200V4.700a2.200 2.200 0 0 1 2.200-2.200zM5.400 5.800h5.200M5.400 8.200h5.200M5.400 10.600h2.800",
  branch:
    "M4.700 5.700v4.600M4.700 5.700a1.600 1.600 0 1 0 0-3.200 1.600 1.600 0 0 0 0 3.200zM4.700 13.500a1.600 1.600 0 1 0 0-3.200 1.600 1.600 0 0 0 0 3.200zM11.300 5.700a1.600 1.600 0 1 0 0-3.200 1.600 1.600 0 0 0 0 3.200zM11.300 5.700v.6a2 2 0 0 1-2 2H6.700a2 2 0 0 0-2 2",
  reload: "M13.300 8a5.300 5.300 0 1 1-1.550-3.750L13.300 5.800M13.300 2.700v3.100h-3.100",
  camera:
    "M6 3.300h4l1.100 1.700h1.400a1.500 1.500 0 0 1 1.500 1.500v5a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 2 11.500v-5A1.500 1.500 0 0 1 3.500 5h1.400zM8 6.700a2.100 2.100 0 1 0 0 4.200 2.100 2.100 0 0 0 0-4.200z",
  outside:
    "M9.700 2.700h3.600v3.600M13.300 2.700L7.500 8.500M11.700 9.300v2.500a1.500 1.500 0 0 1-1.500 1.500H4.200a1.500 1.500 0 0 1-1.500-1.500V5.800a1.500 1.500 0 0 1 1.500-1.500h2.500",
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
