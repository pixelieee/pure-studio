// What an agent tells of its work, as the events that the window knows from pure. It keeps the calls that are open, as
// each update names only what is new.
import type { AgentEvent } from "../../shared/protocol.ts";
import { type Call, type Shown, shown, updated } from "./calls.ts";
import { fields, items, type Json, words } from "./read.ts";

const NO_USAGE = { inputTokens: 0, outputTokens: 0 };
const PLAN: Record<string, string> = { in_progress: "active", completed: "done" };
/** How a turn ended, in pure's words. What is new here counts as an end like any other. */
const STOPS: Record<string, string> = { max_turn_requests: "max_turns", cancelled: "interrupted" };

export const over = (stopReason: string): AgentEvent => ({
  type: "done",
  stopReason: STOPS[stopReason] ?? (stopReason || "end_turn"),
  usage: NO_USAGE,
});

/** The words of a block; a file that it only names is a link. */
function textIn(block: Json): string {
  if (block.type === "text") return words(block.text);
  if (block.type === "resource_link") return `[${words(block.name) || words(block.uri)}](${words(block.uri)})`;
  return "";
}

export class Story {
  readonly #calls = new Map<string, Call>();
  /** What the window has been told of each call, so that it hears only of what is new. */
  readonly #told = new Map<string, string>();
  #message: { kind: string; id: string } | undefined;
  #plans = 0;
  /** Of a conversation that is told again: what the user said, until something else comes. */
  #said: string[] = [];
  #saying = "";

  /** What the window is told after an update. `again`: a conversation from before is told, with the user's part of it. */
  hear(update: Json, again = false): AgentEvent[] {
    const kind = words(update.sessionUpdate);
    if (kind === "user_message_chunk") {
      // Of a message that was just sent the window knows.
      if (!again) return [];
      const id = words(update.messageId);
      // The turn between two messages may have been stopped before anything came of it.
      const before = id === this.#saying ? [] : this.#user();
      this.#saying = id;
      this.#said.push(textIn(fields(update.content)));
      return before;
    }
    const before = this.#user();
    switch (kind) {
      case "agent_message_chunk":
      case "agent_thought_chunk": {
        const text = textIn(fields(update.content));
        if (!text) return before;
        const id = words(update.messageId);
        const last = this.#message;
        this.#message = { kind, id };
        // Another message of the same kind is a paragraph of its own.
        const apart = last?.kind === kind && last.id !== id ? "\n\n" : "";
        return [...before, { type: kind === "agent_message_chunk" ? "text" : "thinking", delta: apart + text }];
      }
      case "tool_call":
      case "tool_call_update":
        this.#message = undefined;
        return [...before, ...this.call(update)];
      case "plan":
        return [...before, ...this.#plan(update)];
      default:
        return before;
    }
  }

  /** A call that is new, or what is new in it. Also for one that is asked about before it was told of. */
  call(update: Json): AgentEvent[] {
    const id = words(update.toolCallId);
    if (!id) return [];
    const was = this.#calls.get(id);
    const now = updated(was, update);
    this.#calls.set(id, now);
    const out = shown(now).flatMap((s) => this.#step(s));
    const ended = (c: Call | undefined) => c?.status === "completed" || c?.status === "failed";
    if (ended(now)) return ended(was) ? out : [...out, ...shown(now).map((s, i) => result(s, now, i === 0))];
    // Output comes whole each time; what is not longer than before waits for the end.
    const before = was?.text ?? "";
    if (now.text.length > before.length && now.text.startsWith(before))
      out.push({ type: "tool_output", id, delta: now.text.slice(before.length) });
    return out;
  }

  of(id: string): Call | undefined {
    return this.#calls.get(id);
  }

  /** The user's words that nothing has followed yet, at the end of a conversation that was told again. */
  rest(): AgentEvent[] {
    return this.#user();
  }

  /** A new turn: what was open in the one before is over. */
  begin(): void {
    this.#calls.clear();
    this.#told.clear();
    this.#message = undefined;
  }

  #step(s: Shown): AgentEvent[] {
    const now = JSON.stringify([s.name, s.input]);
    const before = this.#told.get(s.id);
    if (before === now) return [];
    this.#told.set(s.id, now);
    return [{ type: before === undefined ? "tool_call" : "tool_change", id: s.id, name: s.name, input: s.input }];
  }

  #user(): AgentEvent[] {
    if (!this.#said.length) return [];
    const content = this.#said.join("");
    this.#said = [];
    this.#message = undefined;
    return [{ type: "user", content }];
  }

  #plan(update: Json): AgentEvent[] {
    const steps = items(update.entries).flatMap((e) => {
      const { content, status } = fields(e);
      return typeof content === "string" && content.trim() ? [{ text: content, status: PLAN[words(status)] ?? "pending" }] : [];
    });
    return steps.length ? [{ type: "tool_call", id: `plan ${++this.#plans}`, name: "checklist", input: { steps } }] : [];
  }
}

function result(s: Shown, { status, text, pictures }: Call, first: boolean): AgentEvent {
  const images = pictures.map((p) => ({ type: "image", source: { type: "base64", media_type: p.mediaType, data: p.data } }));
  return {
    type: "tool_result",
    id: s.id,
    name: s.name,
    output: !first ? "" : images.length ? [{ type: "text", text }, ...images] : text,
    isError: status === "failed",
  };
}

/** Turns of a conversation that is told again end where the user speaks next, and at its end. */
export function inTurns(events: readonly AgentEvent[]): AgentEvent[] {
  const out: AgentEvent[] = [];
  for (const e of events) {
    if (e.type === "user" && out.length) out.push(over(""));
    out.push(e);
  }
  return out.length ? [...out, over("")] : out;
}
