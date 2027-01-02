// What a line of the conversation opens. While words are looked for it is there before that, unseen, so that they are
// found in it: how many places there are does not depend on what happens to be open.
import { createContext, type ReactNode, useContext } from "react";
import { Motion } from "../../parts/motion.tsx";

/** The words that are looked for in the conversation, in lower case; "" for none. */
export const Wanted = createContext("");

/** Stands right after the line with the button that opens it. `boxed`: it is rows, in a box. `has`: whether it has the words, where that is quickly told. */
export function Fold({
  open,
  boxed = false,
  has,
  children,
}: {
  open: boolean;
  boxed?: boolean;
  has?: (words: string) => boolean;
  children: ReactNode;
}): ReactNode {
  const words = useContext(Wanted);
  const look = boxed ? "opened boxed" : "opened";
  return (
    <>
      <Motion on={open} kind="grow">
        <div className={look}>{children}</div>
      </Motion>
      {!open && words && (has?.(words) ?? true) && (
        <div className={look} hidden>
          {children}
        </div>
      )}
    </>
  );
}

const FOLDED = ".opened[hidden]";

/** The outermost thing that has to be opened before an element shows. */
function foldOver(e: Element): Element | null {
  let out: Element | null = null;
  for (let fold = e.closest(FOLDED); fold; fold = fold.parentElement!.closest(FOLDED)) out = fold;
  return out;
}

/** The line that has it, for what is folded; what shows is its own. */
export const lineOf = (e: Element): Element => foldOver(e)?.parentElement ?? e;

export const isFolded = (e: Element): boolean => !!foldOver(e);

/** Opens the outermost line around an element, as a click on it would. */
export const unfold = (e: Element): void => foldOver(e)?.parentElement?.querySelector<HTMLElement>("[aria-expanded=false]")?.click();
