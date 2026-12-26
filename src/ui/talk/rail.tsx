// A rail beside a long conversation: one tick for each thing the user said, to see where one is and to go back there.
import { memo, type ReactNode } from "react";
import { useWords } from "../context.ts";

/** Fewer than this need no rail. */
const FEW = 3;

/** `here`: the one whose turn is at the top of the view. */
export const Rail = memo(
  function Rail({ said, here, go }: { said: string[]; here: number; go: (i: number) => void }): ReactNode {
    const { t } = useWords();
    if (said.length < FEW) return null;
    return (
      <nav className="rail" aria-label={t("你说过的话")}>
        {said.map((text, i) => (
          <button key={i} type="button" aria-current={i === here} aria-label={text.slice(0, 200)} onClick={() => go(i)}>
            <span>{text.slice(0, 200)}</span>
          </button>
        ))}
      </nav>
    );
  },
  (a, b) => a.here === b.here && a.go === b.go && a.said.length === b.said.length,
);
