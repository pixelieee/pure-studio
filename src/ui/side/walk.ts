// The keyboard in the list of tasks: for Tab it is one stop, and the arrow keys walk inside. ↑ and ↓ go from row to
// row, → to the buttons of a row or into a folded project, ← back or out of it.
import { type KeyboardEvent, type RefObject, useLayoutEffect } from "react";

const buttons = (box: ParentNode): HTMLButtonElement[] => [...box.querySelectorAll<HTMLButtonElement>("button")];
const ROW = ".row, .folder, .group .round:first-of-type";

/** Rows come and go with every message, so the stop is found anew whenever the list changes. */
export function useOneStop(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const box = ref.current!;
    /** The one that Tab leads to: the task in front, else the last that had the focus. */
    let stop: HTMLButtonElement | undefined;
    const settle = () => {
      const all = buttons(box);
      stop =
        all.find((b) => b === document.activeElement) ??
        all.find((b) => b.matches("[aria-current=true]")) ??
        all.find((b) => b === stop) ??
        all.find((b) => b.matches(ROW));
      for (const b of all) b.tabIndex = b === stop ? 0 : -1;
    };
    settle();
    const watch = new MutationObserver(settle);
    watch.observe(box, { childList: true, subtree: true, attributeFilter: ["aria-current"] });
    box.addEventListener("focusin", settle);
    return () => {
      watch.disconnect();
      box.removeEventListener("focusin", settle);
    };
  }, [ref]);
}

export function walk(e: KeyboardEvent<HTMLElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const at = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
  const rows = buttons(e.currentTarget).filter((b) => b.matches(ROW));
  if (!at) return;
  const line = at.closest(".line, .project, .group");
  const own = line ? buttons(line) : [at];
  const row = rows.indexOf(own.find((b) => rows.includes(b))!);
  const sideways = (): HTMLButtonElement | undefined => {
    const out = e.key === "ArrowLeft";
    // The project folds, or opens, before the step goes on.
    if (at.matches(`.folder[aria-expanded=${out}]`)) return void at.click();
    return own[own.indexOf(at) + (out ? -1 : 1)];
  };
  const to =
    e.key === "ArrowDown"
      ? rows[row + 1]
      : e.key === "ArrowUp"
        ? rows[row - 1]
        : e.key === "Home"
          ? rows[0]
          : e.key === "End"
            ? rows.at(-1)
            : e.key === "ArrowRight" || e.key === "ArrowLeft"
              ? sideways()
              : null;
  if (to === null) return;
  e.preventDefault();
  to?.focus();
}
