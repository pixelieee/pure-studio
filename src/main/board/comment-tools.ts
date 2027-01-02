// The comments of the user for the agent: it reads them with the board, answers each where it stands, and says which is done.
import type { BoardTool } from "../../shared/board-tools.ts";
import { type Comment, type CommentDeed, commentsTold } from "../../shared/comments.ts";
import type { Runs, ToolInfo } from "../browser/server.ts";
import type { Whose } from "./board-store.ts";
import { tool } from "./board-tools.ts";
import type { Comments } from "./comment-store.ts";

const NAME = "board_comment" satisfies BoardTool;

export const COMMENT_TOOL: ToolInfo = tool(
  NAME,
  "Answer a comment on the board",
  "Answer a comment that the user has pinned to a place on the board, by its id. The user sees the answer at that place.",
  {
    comment: { type: "string", description: "Its id, as it stands in the message or in board_read." },
    text: { type: "string", description: "A line or two: what was changed, or what you need to know." },
    done: { type: "boolean", description: "True once what it asks for is done. The user can open it again." },
  },
  ["comment", "text"],
);

/** The tools of the board (`board`), and this one. `tell`: the window hears of each answer. */
export const withComments =
  (board: Runs, comments: Comments, whose: () => Promise<Whose>, tell: (deeds: readonly CommentDeed[]) => void): Runs =>
  async (name, input, more) => {
    if (name !== NAME) {
      const told = await board(name, input, more);
      const open =
        name === ("board_read" satisfies BoardTool) && input.page === undefined ? commentsTold(await comments.read(await whose())) : "";
      return open ? [...told, { type: "text" as const, text: open }] : told;
    }
    const { comment: id, text, done } = input;
    if (typeof text !== "string" || !text.trim()) throw new Error('"text" has to be what you answer.');
    const deeds: CommentDeed[] = [];
    await comments.change(await whose(), (all: readonly Comment[]) => {
      if (!all.some((c) => c.id === id))
        throw new Error(`There is no comment ${JSON.stringify(id)} on the board. Read it with board_read.`);
      deeds.push({ does: "say", id: String(id), said: { by: "agent", text: text.trim().slice(0, 5000), time: Date.now() } });
      if (done === true) deeds.push({ does: "done", id: String(id), done: true });
      return deeds;
    });
    tell(deeds);
    return [{ type: "text" as const, text: done === true ? "Answered, and marked as done." : "Answered." }];
  };
