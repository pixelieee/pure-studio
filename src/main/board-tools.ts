// The board as tools of an agent: it reads what is drawn in words, and draws in shapes.
import { type BoardChange, changeFrom, toldOf } from "../shared/board.ts";
import type { BoardTool } from "../shared/board-tools.ts";
import type { Boards, Whose } from "./boards.ts";
import type { Runs, ToolInfo } from "./browser/server.ts";

const text = (description: string) => ({ type: "string", description });
const number = { type: "number" };
const END = { description: "The id of a shape, or a place {x, y}." };

// Both count as looking: nothing of the project or the computer changes, so a plan can be drawn too, and nobody is asked.
const tool = (name: BoardTool, title: string, description: string, properties: Record<string, unknown>): ToolInfo => ({
  name,
  description,
  inputSchema: { type: "object", properties },
  annotations: { title, readOnlyHint: true, openWorldHint: false },
});

/** What the model is told. Each request carries this, so each thing is said once. */
export const BOARD_TOOL_LIST: readonly ToolInfo[] = [
  tool(
    "board_read",
    "Read the board",
    "Read the board beside this conversation, on which the user draws too: a line for each shape, with its id. Read it before you change what is there.",
    {},
  ),
  tool(
    "board_edit",
    "Draw on the board",
    "Draw on that board when a drawing says more than words, such as a flow or a layout. The user sees it at once and can change it. Leave about 80 px between boxes, as arrows are straight lines from edge to edge. Returns the board. The user has the drawing before them: do not draw it again in your answer.",
    {
      shapes: {
        type: "array",
        description: "New shapes, or changes by id to those that are there: what you leave out stays.",
        items: {
          type: "object",
          properties: {
            id: text("A short name, such as login."),
            kind: { enum: ["box", "text", "note", "arrow"], description: "A note is a remark on a slip of paper, 180 wide." },
            x: number,
            y: number,
            w: { type: "number", description: "Of a box: 160 if left out." },
            h: { type: "number", description: "Of a box: 72 if left out." },
            text: text("Of an arrow: a word or two that stand on it."),
            from: END,
            to: END,
          },
          required: ["id"],
        },
      },
      remove: { type: "array", items: { type: "string" }, description: "Ids of shapes to take away. Their arrows go too." },
    },
  ),
];

/** The tools for one task. `whose`: the board as it is known now. `tell`: the window hears of each change. */
export const boardOf =
  (boards: Boards, whose: () => Promise<Whose>, tell: (change: BoardChange) => void): Runs =>
  async (name, input) => {
    const told = (all: string) => [{ type: "text" as const, text: all || "The board is empty." }];
    if ((name as BoardTool) === "board_read") return told(toldOf(await boards.read(await whose())));
    let change: BoardChange | undefined;
    const board = await boards.edit(await whose(), (is) => (change = changeFrom(is, input)));
    if (change) tell(change);
    return told(toldOf(board));
  };

/** Whose board that of a task is. A task that runs knows best whether its conversation has a name; `known` is that of one that does not. */
export const whoseBoard =
  (stateOf: (task: string) => Promise<Record<string, unknown> | undefined>) =>
  async (task: unknown, known: unknown = null): Promise<Whose> => {
    if (typeof task !== "string" || (known !== null && typeof known !== "string")) throw new Error("expected a task and its conversation");
    const now = await stateOf(task).catch(() => undefined);
    return { task, session: typeof now?.session === "string" ? now.session : known };
  };
