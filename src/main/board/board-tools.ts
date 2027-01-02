// The board as tools of an agent: it reads what is drawn in words, and draws in shapes.
import { type Board, type BoardChange, changeFrom, toldOf } from "../../shared/board.ts";
import type { BoardTool } from "../../shared/board-tools.ts";
import { dataTold, filesOf, filled, type Source } from "../../shared/page-data.ts";
import { apart, boxed } from "../../shared/program.ts";
import type { Runs, ToolInfo } from "../browser/server.ts";
import type { Boards, Whose } from "./board-store.ts";
import { runs, type Seen, seenTold } from "./page-seen.ts";

const text = (description: string) => ({ type: "string", description });
const number = { type: "number" };
const END = { description: "The id of a shape, or a place {x, y}." };

// Both count as looking: nothing of the project or the computer changes, so a plan can be drawn too, and nobody is asked.
export const tool = (
  name: BoardTool,
  title: string,
  description: string,
  properties: Record<string, unknown>,
  required: readonly string[] = [],
): ToolInfo => ({
  name,
  description,
  inputSchema: { type: "object", properties, ...(required.length && { required }) },
  annotations: { title, readOnlyHint: true, openWorldHint: false },
});

/** What the model is told. Each request carries this, so each thing is said once. */
export const BOARD_TOOL_LIST: readonly ToolInfo[] = [
  tool(
    "board_read",
    "Read the board",
    "Read the board beside this conversation, on which the user draws too: a line for each shape, with its id. Read it before you change what is there.",
    { page: text("The id of a page: gives its HTML instead.") },
  ),
  tool(
    "board_edit",
    "Draw on the board",
    "Draw on that board, unasked too, whenever what you plan or explain has a look or a shape: a screen, a flow, how parts belong together. What a screen looks like is a page, real HTML and CSS as it would ship, not boxes. One page a call, the main screen first and under 10,000 characters: until the call is written the user sees nothing. Details come by `replace`. Begin here, not with a draft in a file. The screens of one program are one page, never pages that link to each other: it holds them all with one set of data, and its script switches between them, so that what is done in one shows in the others and the user never leaves the page. Once it works, set its other screens beside it with `of`, `start` and a name in `text`: the same program, begun there. Only what shares nothing, such as two variants, is a page of its own. Leave about 80 px between boxes, as arrows are straight lines from edge to edge. Returns the board. The user has the drawing before them: do not draw it again in your answer. A page is no mere picture: with “运行页面” (“Run the page”) above it, or a double click, the user runs it right there and clicks through it. Never tell them that it cannot be used, or that it has to be exported for that; if something in it does nothing, make it work with a script.",
    {
      shapes: {
        type: "array",
        description: "New shapes, or changes by id to those that are there: what you leave out stays.",
        items: {
          type: "object",
          properties: {
            id: text("A short name, such as login."),
            kind: { enum: ["page", "box", "text", "note", "arrow"], description: "A note is a remark on a slip of paper, 180 wide." },
            x: {
              type: "number",
              description: "Not of a new page: say beside or below.",
            },
            y: number,
            beside: text("Of a new page: the id of the page it goes to the right of, such as the next step of a flow."),
            below: text(
              "Of a new page: the id of the page it goes under, such as the same screen in dark, or the first of another group. Without either, pages follow each other in rows. The distances are ours.",
            ),
            w: { type: "number", description: "Of a box 160, of a page 1280 if left out, with of as wide as that page. A phone is 390." },
            h: { type: "number", description: "Of a box 72, of a page 800 if left out, with of as high as that page. A phone is 844." },
            text: text("Of an arrow: a word or two that stand on it. Of a page: its name."),
            html: text(
              'Of a page: the whole document, styles and scripts within. Nothing is loaded, so draw icons as SVG, and nothing can be stored. `alert`, `confirm` and `prompt` do nothing there: ask in the page itself. Whenever you change it, it is run once out of sight, and the answer says which errors it had and what text it shows. It begins at the screen named in `document.documentElement.dataset.start`, when that is set, and shows it as in use: a detail with an example open, nothing empty. Make what looks like a control work, first with the shortest script that does it, added by `replace`: write it right into the call, without a draft in your thoughts, which can use up the whole reply. On the board it is drawn as it looks once its scripts have run. Numbers from a file of the project are not typed into it: `<script type="application/json" id="sales" data-file="sales.csv"></script>` is filled with what is in that file each time the page is drawn or run, so `JSON.parse(document.getElementById("sales").textContent)` gives a list of rows, each an object by the names of the columns, from CSV, TSV or JSON of up to 5 MB.',
            ),
            of: text(
              "Of a page, instead of html: the id of the page whose program it shows. What changes there changes here. An app of several screens is one page with html, and beside it one page with `of` and `start` for each other screen: so the user sees them all at once.",
            ),
            start: text("With of: the screen it begins at, by the name that the script knows, such as today."),
            notes: text("Of a page that is a slide: what the speaker says to it. Only the speaker sees it, while presenting."),
            replace: {
              type: "array",
              description: "To change a page that is there, instead of all its html. Each old text has to be in it once.",
              items: { type: "object", properties: { old: { type: "string" }, new: { type: "string" } }, required: ["old", "new"] },
            },
            tweaks: {
              type: "array",
              description:
                "Of a page that has its html: what the user can then set by a field beside it, without you, such as its one accent colour, how close things stand, dark or light. Each is a variable in `:root` or an attribute of the html tag, and has the value that it begins with in the html. What stands in one place only they change by hand as it is. This list takes the place of the one before; [] for none.",
              items: {
                type: "object",
                properties: {
                  name: text("What the user reads, such as Accent."),
                  sets: text("Such as --accent or data-density. Without more below it is a colour."),
                  from: number,
                  to: number,
                  step: number,
                  options: {
                    type: "array",
                    description: "With the values on and off it is a switch.",
                    items: { type: "object", properties: { name: { type: "string" }, value: { type: "string" } }, required: ["value"] },
                  },
                },
                required: ["name", "sets"],
              },
            },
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

/** The tools in a project whose screens look like this (main/project/project-look.ts). */
export const boardToolsWith = (tools: readonly ToolInfo[], look: string): readonly ToolInfo[] =>
  tools.map((t) =>
    t.name === "board_edit"
      ? {
          ...t,
          description: `${t.description}\n\nOther conversations see the files of the project, but not this board. What its DESIGN.md says of its look is told here in each of them.${look && `\n\n${look}`}`,
        }
      : t,
  );

/** The tools for one task. `whose`: the board as it is known now. `tell`: the window hears of each change. `read`: what is in files of its project.
 *  `see`: runs pages and says what they show. */
export const boardOf =
  (
    boards: Boards,
    whose: () => Promise<Whose>,
    tell: (change: BoardChange) => void,
    read: (files: readonly string[]) => Promise<Source[]>,
    see: (pages: readonly { id: string; html: string; w: number; h: number }[]) => Promise<Seen[]>,
  ): Runs =>
  async (name, input) => {
    const told = (all: string) => [{ type: "text" as const, text: all || "The board is empty." }];
    if ((name as BoardTool) === "board_read") {
      const { board, byHand } = await boards.show(await whose(), typeof input.page === "string" ? input.page : undefined);
      if (input.page === undefined) return told(toldOf(board, byHand));
      const page = board.find((s) => s.id === input.page);
      if (page?.kind !== "page") throw new Error(`There is no page ${JSON.stringify(input.page)} on the board.`);
      return told(page.notes ? `${page.html}\n\nSpeaker notes, not part of the HTML:\n${page.notes}` : page.html);
    }
    let change: BoardChange | undefined;
    let before: Board = [];
    const { board, byHand } = await boards.edit(await whose(), (is, by) => {
      before = is;
      change = changeFrom(is, input, by);
      return change;
    });
    if (change) tell(change);
    const amiss = change?.amiss ? `\n\nDrawn without these tweaks:\n${change.amiss.join("\n")}` : "";
    const asks = change?.put.some((s) => s.kind === "page") ? boxed(board) : [];
    const boxes = asks.length
      ? `\n\nThe script calls alert, confirm or prompt in: ${asks.join(", ")}. The board shows no such box, so what waits for it does nothing. Ask or tell in the page itself: a form, a dialog of its own, or a line.`
      : "";
    const split = change?.put.some((s) => s.kind === "page") ? apart(board) : [];
    const parts = split.length
      ? `\n\nThese lead to pages with a program of their own: ${split.join(", ")}. The user leaves the page there, and what they did is not known in the next one. Screens of one program belong in one page: put them there, let its script switch between them, and set the others with \`of\` and \`start\`.`
      : "";
    const gets = [];
    const toRun = [];
    for (const s of change?.put ?? []) {
      if (s.kind !== "page") continue;
      const files = filesOf(s.html);
      const sources = files.length ? await read(files) : [];
      if (files.length && s.of === undefined) gets.push(`\n\n${dataTold(s.id, sources)}`);
      const was = before.find((b) => b.id === s.id);
      const same = was?.kind === "page" && was.html === s.html && was.w === s.w && was.h === s.h;
      if (!same && runs(s.html)) toRun.push({ id: s.id, html: filled(s.html, sources), w: s.w, h: s.h });
    }
    const seen = toRun.length ? `\n\n${seenTold(await see(toRun))}` : "";
    return told(toldOf(board, byHand) + amiss + gets.join("") + seen + boxes + parts);
  };

/** Whose board that of a task is. A task that runs knows best whether its conversation has a name; `known` is that of one that does not. */
export const whoseBoard =
  (stateOf: (task: string) => Promise<Record<string, unknown> | undefined>) =>
  async (task: unknown, known: unknown = null): Promise<Whose> => {
    if (typeof task !== "string" || (known !== null && typeof known !== "string")) throw new Error("expected a task and its conversation");
    const now = await stateOf(task).catch(() => undefined);
    return { task, session: typeof now?.session === "string" ? now.session : known };
  };
