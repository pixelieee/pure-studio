// Whether the window is dark now, for what can't be coloured by the style sheets.
import { useSyncExternalStore } from "react";

const dark = matchMedia("(prefers-color-scheme: dark)");
/** Whether the window is dark now. */
export const useDark = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      dark.addEventListener("change", listener);
      return () => dark.removeEventListener("change", listener);
    },
    () => dark.matches,
  );
