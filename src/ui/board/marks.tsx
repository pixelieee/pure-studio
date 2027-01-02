// What stands around the shapes of a board: those that are chosen, the corners to drag one by, those that were asked for in the
// conversation, and the frame that the pointer draws.
import type { ReactNode } from "react";
import { type Board, type Point, roomOf, type Shape } from "../../shared/board.ts";
import { measure } from "./shapes.tsx";
import { inWindow, type View } from "./view.ts";

/** Of a room, in shares of its sides. `data-corner` gives the number of one. */
export const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

const framed = (a: Point, b: Point) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

/** `sized`: the one shape that has corners now. `asked`: with the time it was asked for, as it is shown anew each time. */
export function Marks({
  board,
  view,
  chosen,
  sized,
  asked,
  time,
  frame,
}: {
  board: Board;
  view: View;
  chosen: readonly Shape[];
  sized: Shape | undefined;
  asked: readonly Shape[];
  time: number;
  frame: { at: Point; to: Point } | null;
}): ReactNode {
  /** Around a shape, so many px away from it. */
  const around = (s: Shape, by: number) => {
    const room = roomOf(board, s, measure);
    if (!room) return null;
    const { x, y } = inWindow(view, room);
    return { x: x - by, y: y - by, width: room.w * view.scale + 2 * by, height: room.h * view.scale + 2 * by };
  };
  const room = sized && roomOf(board, sized, measure);
  return (
    <>
      {chosen.map((s) => {
        const at = around(s, 3);
        return at && <rect key={s.id} className="chosen" {...at} rx={6} />;
      })}
      {room &&
        CORNERS.map(([cx, cy], i) => {
          const p = inWindow(view, { x: room.x + cx * room.w, y: room.y + cy * room.h });
          return (
            <rect
              key={`${cx} ${cy}`}
              className={cx === cy ? "corner-of" : "corner-of is-other"}
              data-corner={i}
              x={p.x - 4 + (cx ? 3 : -3)}
              y={p.y - 4 + (cy ? 3 : -3)}
              width={8}
              height={8}
              rx={2}
            />
          );
        })}
      {asked.map((s) => {
        const at = around(s, 4);
        return at && <rect key={`${s.id} ${time}`} className="asked-for" {...at} rx={6} />;
      })}
      {frame && <rect className="frame" {...framed(inWindow(view, frame.at), inWindow(view, frame.to))} />}
    </>
  );
}
