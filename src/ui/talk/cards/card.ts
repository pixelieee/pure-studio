// What the cards that wait for the user have in common. Pure but for the message box.
import type { Word } from "../../words.ts";

/** Who asks, when it is not the agent of the task itself. */
export const from = (agent: string): string => (agent === "agent" ? "" : agent.replace(/^agent\//, ""));

/** Why pure asks, where that is known here: in its words, and in ours. */
export const REASONS: Record<string, Word> = {
  "in plan mode this tool asks each time": "计划模式下每次都会询问",
  "a worker's MCP calls ask each time": "分出去的 agent 每次使用都会询问",
};

/** How long a card that has just come takes no key: one that was meant for the message box must not answer it. */
export const SETTLE_MS = 600;

export const message = (): HTMLTextAreaElement | null => document.querySelector("#message");

/** Whether the user is writing nothing just now, so that the keys may go to a card. */
export const unoccupied = (): boolean => {
  const at = document.activeElement;
  return at === document.body || (at === message() && !message()?.value);
};
