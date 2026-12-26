// The checklist the agent keeps of its task: the input of its latest `checklist` call, always the whole list.

export interface Todo {
  text: string;
  status: "pending" | "active" | "done";
}

/** The list in a call's input, or null when it holds none. The input is the model's, so each step is checked. */
export function todosOf(input: Record<string, unknown>): Todo[] | null {
  if (!Array.isArray(input.steps)) return null;
  const steps = input.steps.flatMap((s: unknown): Todo[] => {
    const { text, status } = (s ?? {}) as Record<string, unknown>;
    if (typeof text !== "string" || !text.trim()) return [];
    return [{ text: text.trim(), status: status === "done" || status === "active" ? status : "pending" }];
  });
  return steps.length ? steps : null;
}

/** What the folded list says: how many are done, and what is under way, or else what comes next. */
export function gist(todos: readonly Todo[]): { done: number; text: string } {
  const active = todos.filter((s) => s.status === "active");
  const next = todos.find((s) => s.status !== "done");
  return { done: todos.filter((s) => s.status === "done").length, text: active.map((s) => s.text).join(" · ") || (next?.text ?? "") };
}
