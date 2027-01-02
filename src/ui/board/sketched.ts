// What the user sketched goes along with the next message, as a picture and in words: they need not say that it is there.
import { type RefObject, useEffect } from "react";
import { type Shape, toldOf } from "../../shared/board.ts";
import { boardText } from "../../shared/picked.ts";
import { useWords } from "../context.ts";
import { drawnOf, takeSketch } from "../state/board.ts";
import { state, type Task } from "../state/state.ts";
import { beforeSending, quoteBoard, unquoteBoard } from "../state/tasks/messages.ts";
import { pictureOf } from "./picture.ts";

/** How long the user has drawn nothing more, in ms. */
const PAUSE = 400;

export function useSketched(task: Task, board: readonly Shape[], drawing: RefObject<SVGGElement | null>): void {
  const { t } = useWords();
  const { id } = task;
  const { mine } = drawnOf(task);
  // biome-ignore lint/correctness/useExhaustiveDependencies: after a sketch, as the board is then
  useEffect(() => {
    if (!mine) return;
    const { open } = state;
    let taken: Promise<void> | undefined;
    const take = async () => {
      if (!takeSketch(id)) return;
      if (board.every((s) => s.kind === "page")) return unquoteBoard(open);
      const picture = await pictureOf(board, drawing.current!).catch(() => null);
      await quoteBoard(open, boardText(t("白板"), toldOf(board)), picture);
    };
    const once = () => {
      taken ??= take();
      return taken;
    };
    // Not with each line of several, but at the latest when a message goes out.
    const timer = setTimeout(once, PAUSE);
    beforeSending(once);
    return () => {
      clearTimeout(timer);
      beforeSending(null);
    };
  }, [mine]);
}
