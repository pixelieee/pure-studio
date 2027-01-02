// The way back from what puts things out of sight: for some seconds the last of them can be undone at once.
import type { Level } from "../../shared/config.ts";
import { saidIn } from "../memory/lines.ts";
import { list, spare } from "./agents/processes.ts";
import { changeMemory } from "./memory.ts";
import { save } from "./settings.ts";
import { type Gone, set, state } from "./state.ts";

const TIME = 8000;
let timer: ReturnType<typeof setTimeout> | undefined;

function offer(gone: Gone | null): void {
  clearTimeout(timer);
  set({ gone });
  if (gone) timer = setTimeout(() => set({ gone: null }), TIME);
}

/** Several tasks archived one after the other come back together. */
export function offerTask(session: string, title: string): void {
  const before = state.gone?.kind === "tasks" ? state.gone.tasks.filter((t) => t.session !== session) : [];
  offer({ kind: "tasks", tasks: [...before, { session, title }] });
}

export const offerProject = (gone: Omit<Extract<Gone, { kind: "project" }>, "kind">): void => offer({ kind: "project", ...gone });

export const offerMemory = (gone: Omit<Extract<Gone, { kind: "memory" }>, "kind">): void => offer({ kind: "memory", ...gone });

/** Take out a line that is remembered, with the way back. */
export async function forgetLine(project: string, level: Level, line: string): Promise<void> {
  const came = await changeMemory(project, { type: "forget", level, line });
  if ("refused" in came) return set({ trouble: came.refused });
  const { text } = saidIn(line);
  const { removed } = came.now;
  // A pure that can't put a line back where it was writes it down again.
  offerMemory({ project, text, removed: true, back: removed ? { type: "restore_memory", ...removed } : { type: "remember", level, text } });
}

/** A task is back by another way. */
export function forget(session: string): void {
  if (state.gone?.kind !== "tasks" || !state.gone.tasks.some((t) => t.session === session)) return;
  const tasks = state.gone.tasks.filter((t) => t.session !== session);
  offer(tasks.length ? { kind: "tasks", tasks } : null);
}

export function takeBack(): void {
  const { gone, boot } = state;
  if (!gone || !boot) return;
  offer(null);
  if (gone.kind === "memory")
    return void changeMemory(gone.project, gone.back).then((came) => {
      if ("refused" in came) set({ trouble: came.refused });
    });
  const { archived, projects, folded } = boot.settings;
  if (gone.kind === "tasks") {
    save({ archived: archived.filter((id) => !gone.tasks.some((t) => t.session === id)) });
    return;
  }
  const { path, at, saved } = gone;
  if (projects.includes(path)) return;
  if (saved) set({ saved: { ...state.saved, [path]: saved } });
  save({ projects: projects.toSpliced(at, 0, path), ...(gone.folded && { folded: [...folded, path] }) });
  // Its tasks may have gone on after that list was read.
  if (spare) void list(spare.id, path, true);
}
