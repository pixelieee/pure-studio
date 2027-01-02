// A rail beside a long conversation: one tick for each thing the user said, to see where one is and to go back there.
// Beside the tick under the pointer: what was said, and how the answer begins.
import { memo, type ReactNode, useMemo } from "react";
import { useWords } from "../../context.ts";
import { wordsOf } from "../../review/notes.ts";
import type { Turn } from "../thread.ts";

/** Fewer than this need no rail. */
const FEW = 3;
const MOST = 200;
/** Pictures in a row, as many as the card is wide. */
const SHOWN = 3;

/** Markdown as one plain line. */
const plain = (text: string) =>
  text
    .slice(0, 3 * MOST)
    .replace(/^```.*$/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(#+|[-*+>]|\d+\.|\|)\s+/gm, "")
    .replace(/[*`|]|__/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MOST);

const said = (turn: Turn) => (turn.user ? wordsOf(turn.user.text).slice(0, MOST) : "");

/** `here`: the place of the turn that is at the top of the view. */
export const Rail = memo(
  function Rail({ turns, here, go }: { turns: Turn[]; here: number; go: (i: number) => void }): ReactNode {
    const { t } = useWords();
    if (turns.length < FEW) return null;
    return (
      <nav className="rail" aria-label={t("你说过的话")}>
        {turns.map((turn, i) => (
          <button key={turn.id} type="button" aria-current={i === here} aria-label={said(turn) || t("图片")} onClick={() => go(i)}>
            <Card turn={turn} />
          </button>
        ))}
      </nav>
    );
  },
  (a, b) => a.here === b.here && a.go === b.go && a.turns.length === b.turns.length && a.turns.at(-1)?.end === b.turns.at(-1)?.end,
);

const Card = memo(
  function Card({ turn }: { turn: Turn }): ReactNode {
    const answer = useMemo(() => plain(turn.items.findLast((i) => i.kind === "text")?.text ?? ""), [turn]);
    const words = said(turn);
    return (
      <span>
        {!!turn.user?.pictures?.length && (
          <i>
            {turn.user.pictures.slice(0, SHOWN).map((src, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
              <img key={i} src={src} alt="" />
            ))}
            {turn.user.pictures.length > SHOWN && `+${turn.user.pictures.length - SHOWN}`}
          </i>
        )}
        {words && <b>{words}</b>}
        {answer && <small>{answer}</small>}
      </span>
    );
  },
  (a, b) => a.turn.user === b.turn.user && a.turn.end === b.turn.end,
);
