// The clicks at a place of a picture that the user is being asked about. An agent sees one picture and the window shows a
// cut of it with the question, so the yes is for that picture and for no later one. While the user sees the page itself,
// the agent's pointer waits there at the place.
import { pageTool } from "../../shared/browser.ts";
import type { AgentLine } from "../../shared/protocol.ts";
import type { Hand } from "./hand.ts";
import type { Shot } from "./shot.ts";

interface Place {
  x: number;
  y: number;
}
/** A picture that was given to an agent, and the hand that took it. */
interface Taken {
  shot: Shot;
  hand: Hand;
}
interface Question extends Place {
  id: string;
  /** What its agent had last; absent when it never had one. */
  of: Taken | undefined;
  /** The click is still to come then. */
  allowed: boolean;
}
interface Task {
  /** Given out, and not seen to arrive at an agent yet. */
  taken: Taken[];
  /** The last one of each agent, by its path. */
  last: Map<string, Taken>;
  open: Question[];
}

/** So many pictures may be on their way to the agents of a task at once. */
const MANY = 8;

export class Asked {
  private readonly tasks = new Map<string, Task>();

  private in(task: string): Task {
    let one = this.tasks.get(task);
    if (!one) {
      one = { taken: [], last: new Map(), open: [] };
      this.tasks.set(task, one);
    }
    return one;
  }

  /** An agent of a task is given this picture. */
  took(task: string, shot: Shot, hand: Hand): void {
    const one = this.in(task);
    one.taken = [...one.taken, { shot, hand }].slice(-MANY);
  }

  /** Something that an agent process of a task said. */
  hear(task: string, line: AgentLine): void {
    if (line.kind !== "event") return;
    const { event: e, agent } = line;
    if (e.type === "tool_result" && !e.isError && pageTool(e.name) === "browser_screenshot" && typeof e.output !== "string") {
      const data = e.output.find((b) => b.type === "image")?.source?.data;
      const one = this.in(task);
      const taken = one.taken.find((t) => t.shot.data === data);
      if (taken) {
        one.last.set(agent, taken);
        one.taken = one.taken.filter((t) => t !== taken);
      }
    }
    if (e.type === "approval_request" && pageTool(e.name) === "browser_click") {
      const { x, y } = e.input;
      if (typeof x !== "number" || typeof y !== "number") return;
      const one = this.in(task);
      const of = one.last.get(agent);
      one.open.push({ id: e.id, x, y, of, allowed: false });
      of?.hand.wait({ shot: of.shot, x, y });
    }
    if (e.type === "approval" && e.allow) {
      const question = this.tasks.get(task)?.open.find((q) => q.id === e.id);
      if (!question) return;
      question.allowed = true;
      question.of?.hand.wait(undefined, true);
    } else if (e.type === "approval" || e.type === "tool_result") this.end(task, e.id);
  }

  /** The user refused, or the call is over. */
  private end(task: string, id: string): void {
    const one = this.tasks.get(task);
    const question = one?.open.find((q) => q.id === id);
    if (!one || !question) return;
    if (!question.allowed) question.of?.hand.wait();
    one.open = one.open.filter((q) => q !== question);
  }

  /** Whether a click there in this picture is what the user was asked about, if they were asked at all. */
  fits(task: string, { x, y }: Place, shot: Shot): boolean {
    const asked = this.tasks.get(task)?.open.filter((q) => q.x === x && q.y === y) ?? [];
    return !asked.length || asked.some((q) => q.of?.shot.data === shot.data);
  }

  /** The turn of a task's agent is over, or its process (`gone`). */
  over(task: string, gone: boolean): void {
    for (const { id } of this.tasks.get(task)?.open ?? []) this.end(task, id);
    if (gone) this.tasks.delete(task);
  }
}
