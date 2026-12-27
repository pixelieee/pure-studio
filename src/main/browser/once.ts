// The user's yes in a card of pure that named the page and said that the tab is theirs. It counts for that one act, so that
// they are not asked twice: once for the act, and once for the tab.
import { isDeepStrictEqual } from "node:util";
import { type PageTool, pageTool } from "../../shared/browser.ts";
import type { AgentLine } from "../../shared/protocol.ts";

/** One call of a tool, as the agent makes it. */
export interface Call {
  tool: PageTool;
  input: Record<string, unknown>;
}
interface Request extends Call {
  task: string;
  id: string;
  /** What the card showed when the user said yes: which tab, and where it was. */
  of?: { page: string; url: string };
}

export class Once {
  private open: Request[] = [];

  /** Something that an agent process of a task said. */
  hear(task: string, line: AgentLine): void {
    if (line.kind !== "event") return;
    const { event: e } = line;
    if (e.type === "approval_request") {
      const tool = pageTool(e.name);
      if (tool) this.open.push({ task, id: e.id, tool, input: e.input });
    } else if (e.type === "tool_result" || (e.type === "approval" && !e.allow))
      this.open = this.open.filter((r) => r.task !== task || r.id !== e.id);
  }

  /** The user said yes to a request, in a card that named this tab and address. */
  yes(task: string, id: string, page: string, url: string): void {
    const request = this.open.find((r) => r.task === task && r.id === id);
    if (request) request.of = { page, url };
  }

  /** Whether a call in a page is one that they said yes to so. It is used up by that. */
  take(task: string, { tool, input }: Call, page: string, url: string): boolean {
    const request = this.open.find(
      (r) => r.task === task && r.tool === tool && r.of?.page === page && r.of.url === url && isDeepStrictEqual(r.input, input),
    );
    this.open = this.open.filter((r) => r !== request);
    return !!request;
  }

  /** The turn of a task's agent is over. */
  over(task: string): void {
    this.open = this.open.filter((r) => r.task !== task);
  }
}
