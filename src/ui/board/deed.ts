// What the pointer does on the board while it is down.
import type { Point, Board as Shapes } from "../../shared/board.ts";
import type { View } from "./view.ts";

/** `was`: the board, or the view, as it was before. `one`: the shape that was taken hold of, and whether it `had` been chosen before. */
export type Deed =
  | { does: "pan"; at: Point; was: View }
  | { does: "move"; at: Point; was: Shapes; ids: ReadonlySet<string>; one: string; had: boolean; goes: boolean }
  | { does: "size"; was: Shapes; id: string; fixed: Point; goes: boolean }
  | { does: "frame"; at: Point; to: Point }
  | { does: "make"; at: Point; id: string; was: Shapes; goes: boolean };
