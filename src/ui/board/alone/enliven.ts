// Asks the agent to make pages work that are only looks.
import type { Task } from "../../state/state.ts";
import { say } from "../../state/tasks/messages.ts";
import { toMessage } from "../../state/view.ts";
import { toWork } from "../../words.ts";
import type { Page } from "../pick.ts";

export function enliven(task: Task, pages: readonly Page[], lang: "zh" | "en"): void {
  const names = pages.map((s) => s.text || s.id);
  void say(task, toWork(names, lang), []);
  toMessage();
}
