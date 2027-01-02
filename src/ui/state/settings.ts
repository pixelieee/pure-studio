// The settings of the window and of the agent, and the models it can use.
import { type Settings, SIZES } from "../../shared/bridge.ts";
import type { Config, ConfigPatch } from "../../shared/config.ts";
import type {
  AgentState,
  Effort,
  Kept,
  Mode,
  ModelEntry,
  ProviderCheck,
  ProviderEntry,
  SkillEntry,
  Summed,
} from "../../shared/protocol.ts";
import type { UsageReport } from "../../shared/usage.ts";
import { plainName } from "../parts/exact.ts";
import { packedFrom } from "../talk/thread.ts";
import { ask, stateOf } from "./agents/calls.ts";
import { chosenId } from "./agents/chosen.ts";
import { askAgent, atHand, awake, measure, renew, renewAll, sized, spare, warm } from "./agents/processes.ts";
import { agentAt, change, front, reason, restful, type State, set, state, taskOf } from "./state.ts";

/** Draw everything one size larger or smaller. */
export function resize(by: 1 | -1): void {
  const size = SIZES[SIZES.indexOf(state.boot?.settings.size ?? 1) + by];
  if (size) save({ size });
}

/** What new tasks may do unasked; the one that is being written follows. */
export function setDefaultMode(mode: Mode): void {
  save({ mode });
  if (spare)
    void ask(spare.id, { type: "set", mode }).then(
      (fresh) => set({ fresh }),
      () => {},
    );
}

/** Whether agents may use the web tabs. Those at work are refused at once when they may not. */
export function setBrowse(browse: boolean): void {
  save({ browse });
  renewAll();
}

/** Give up the summary that the user asked for. The conversation stays as it was. */
export function stopCompact(id: string): void {
  change(id, (t) => ({ ...t, packEnds: true }));
  window.studio.send(id, { type: "interrupt" });
}

/** Summarize the conversation of a task, to make room in its context. */
export async function compact(id: string): Promise<void> {
  const task = taskOf(id);
  if (!task || !restful(task)) return;
  change(id, (t) => ({ ...t, packing: Date.now(), packEnds: false }));
  set({ trouble: "" });
  try {
    await awake(task);
    // Stopped before there was an agent to ask.
    if (taskOf(id)?.packEnds) return change(id, (t) => ({ ...t, packing: 0 }));
    const {
      before,
      after,
      state: s,
      ...summed
    } = (await window.studio.ask(id, { type: "compact" })) as unknown as {
      before: number;
      after: number;
      state: AgentState;
    } & Summed;
    change(id, (t) => ({
      ...t,
      state: sized(t.state, s),
      thread: packedFrom(t.thread, before, summed),
      ...(Number.isFinite(after) && { packed: { context: s.stats.context, after } }),
      mended: true,
    }));
  } catch (e) {
    if (!taskOf(id)?.packEnds) set({ trouble: reason(e) });
  }
  change(id, (t) => ({ ...t, packing: 0 }));
}

export function save(patch: Partial<Settings>): void {
  if (!state.boot) return;
  const settings = { ...state.boot.settings, ...patch };
  set({ boot: { ...state.boot, settings } });
  void window.studio.save(settings);
}

/** Change how the task in front works, or the next one when none is. */
export async function configure(patch: { model?: string; effort?: Effort; mode?: Mode; swarm?: boolean }): Promise<void> {
  const task = front(state);
  const { chosen } = state;
  const id = task?.id ?? (chosen ? chosenId() : spare?.id);
  if (!id) return;
  set({ trouble: "" });
  const { model, effort } = patch;
  const before = agentAt(state);
  if (task?.thread.running && (model || effort))
    return change(id, (t) => ({ ...t, next: { ...(model ? {} : t.next), ...(model && { model }), ...(effort && { effort }) } }));
  try {
    if (task) await awake(task);
    const next = await ask(id, { type: "set", ...patch });
    if (taskOf(id)) change(id, (t) => ({ ...t, state: sized(t.state, next), mended: t.mended || !!patch.model }));
    else if (!next.guest) set({ fresh: next });
    else if (chosenId() === id && state.chosen) set({ chosen: { ...state.chosen, state: next } });
    if (model || effort) remember(next, before);
    if (next.contextWindow === null) void measure(id);
  } catch (e) {
    set({ trouble: reason(e) });
  }
}

/** The model that was chosen, and how hard it thinks, and the one `before` it: the menu has both at hand from now on. */
function remember(...chosen: (AgentState | null | undefined)[]): void {
  const now = chosen.flatMap((a) =>
    a?.provider && a.model && !a.guest ? [{ model: `${a.provider}/${a.model}`, ...(a.effort && { effort: a.effort }) }] : [],
  );
  const all = new Map<string, Settings["models"][number]>();
  for (const m of [...now, ...(state.boot?.settings.models ?? [])]) if (!all.has(m.model)) all.set(m.model, m);
  save({ models: [...all.values()].slice(0, 5) });
}

/** Use the model that was chosen while the turn ran. A message that waited has begun the next turn: then after that one. */
export async function turnOver(id: string): Promise<void> {
  const before = taskOf(id)?.state;
  const { next } = taskOf(id) ?? {};
  if (!next) return;
  const now = await ask(id, { type: "set", ...next }).catch((e) => {
    if (reason(e) !== "busy") set({ trouble: reason(e) });
    return reason(e) === "busy" ? undefined : null;
  });
  if (now === undefined) return;
  if (now) remember(now, before);
  change(id, ({ next: _, ...t }) => (now ? { ...t, state: sized(t.state, now), mended: t.mended || !!next.model } : t));
}

/** `own`: those of pure, whoever does the task in front. */
export async function loadModels(own = false): Promise<void> {
  const [task, chosen] = own ? [front(state)?.guest ? undefined : front(state), null] : [front(state), state.chosen];
  const id = task?.id ?? (chosen ? chosenId() : spare?.id);
  if (!id) return;
  try {
    if (task) await awake(task);
    const { models } = await window.studio.ask(id, { type: "models" });
    if (!Array.isArray(models)) return;
    if (task?.guest || (!task && chosen)) set({ theirs: { of: id, models } });
    else set({ models: models as ModelEntry[] });
  } catch (e) {
    set({ trouble: reason(e) });
  }
}

/** What the message box writes to: a task, or a project for the next one. */
export const placeOf = (s: State): string => s.open ?? s.project ?? "";

/** The models that the task in front can go on with, or the next one can begin with; null while they are not known. */
export function modelsAt(s: State): ModelEntry[] | null {
  const task = front(s);
  if (!(task ? task.guest : s.chosen)) return s.models;
  return s.theirs && s.theirs.of === (task?.id ?? chosenId()) ? s.theirs.models : null;
}

/** Read the skills of the process that the message box writes to. A pure that has no such request has none. */
export async function loadSkills(): Promise<void> {
  const of = placeOf(state);
  const task = front(state);
  if (task ? task.guest : state.chosen) return set({ skills: { of, list: [] } });
  const id = task?.id ?? spare?.id;
  if (!id) return;
  try {
    if (task) await awake(task);
    const { skills } = await window.studio.ask(id, { type: "skills" });
    if (!Array.isArray(skills)) return;
    const list = (skills as SkillEntry[]).filter((k) => typeof k?.name === "string" && typeof k.description === "string");
    set({ skills: { of, list } });
  } catch {}
}

/** The project that the settings speak about, and where the next task starts. */
export function aim(project: string): void {
  set({ project });
  void warm(project);
}

/** What was used in the last `days` days, in all projects. */
export async function usageOf(days: number): Promise<UsageReport> {
  const report = (await askAgent({ type: "usage", days })) as unknown as UsageReport;
  return { ...report, tasks: report.tasks.map((u) => ({ ...u, title: plainName(u.title) })) };
}

export async function loadConfig(): Promise<void> {
  try {
    const { settings, file } = await askAgent({ type: "settings" });
    set({ config: settings as Config, configFile: typeof file === "string" ? file : "", untold: null });
  } catch (e) {
    const why = reason(e);
    set({ config: null, configFile: "", untold: { older: why.startsWith("unknown type"), why } });
  }
}

/** Change the agent's own settings. It checks them, and says why when it refuses. */
export async function saveConfig(settings: ConfigPatch): Promise<void> {
  set({ trouble: "" });
  try {
    set({ config: (await askAgent({ type: "save_settings", settings })).settings as Config });
  } catch (e) {
    set({ trouble: reason(e) });
    return;
  }
  // The process that waits for the next task began with the old ones.
  if (typeof settings.effort === "string") await askAgent({ type: "set", effort: settings.effort }).then(fresh, () => {});
}

const fresh = (state: unknown): void => set({ fresh: state as AgentState });

/** The model that new tasks start with. */
export async function setNextModel({ provider, id }: ModelEntry): Promise<void> {
  await saveConfig({ provider, model: id });
  await askAgent({ type: "set", model: `${provider}/${id}` }).then(fresh, () => {});
}

export async function loadProviders(): Promise<void> {
  try {
    const { providers } = await window.studio.ask(await atHand(), { type: "providers" });
    if (Array.isArray(providers)) set({ providers: providers as ProviderEntry[] });
  } catch {}
}

export async function modelsOf(provider: string): Promise<ModelEntry[]> {
  const { models } = await window.studio.ask(await atHand(), { type: "models" });
  return Array.isArray(models) ? (models as ModelEntry[]).filter((m) => m.provider === provider) : [];
}

/** What is said in a recording, by the model chosen for it; "" when nothing is. */
export async function transcribe(audio: { media_type: string; data: string }): Promise<string> {
  const voice = state.boot?.settings.voice ?? "";
  const at = voice.indexOf("/");
  const { text } = await askAgent({ type: "transcribe", provider: voice.slice(0, at), model: voice.slice(at + 1), audio });
  return String(text ?? "");
}

/** Ask a service whether its key and address are right. Null with a pure that can't, and when nothing came back. */
export const checkService = (name: string): Promise<ProviderCheck | null> =>
  askAgent({ type: "check_provider", name }).then(
    (r) => r as unknown as ProviderCheck,
    () => null,
  );

/** A service that was set up and then said no. */
export class Refusal extends Error {
  readonly check: ProviderCheck;
  constructor(check: ProviderCheck) {
    super(check.message ?? "");
    this.check = check;
  }
}

/** Forget a service with its key. What is still there of it, which only the user can take away. */
export async function dropService(name: string): Promise<Kept[]> {
  const { kept, state: fresh } = await askAgent({ type: "remove_provider", name });
  set({ fresh: fresh as AgentState, models: null });
  await loadProviders();
  renew();
  return kept as Kept[];
}

/**
 * Set a service up and use it from now on. False: it is set up, but a model has to be chosen first. Throws a
 * `Refusal` when a new key or address is not right, before anything is done with it.
 */
export async function setUp({
  typed = false,
  ...service
}: {
  provider: string;
  key?: string;
  api?: string;
  baseURL?: string;
  model?: string;
  /** The user wrote the address, so it may be wrong. */
  typed?: boolean;
}): Promise<boolean> {
  const id = await atHand();
  const fresh = await ask(id, { type: "setup", ...service, save: true }).catch(async (e) => {
    // It may have come half way, such as in use but not saved: show what is.
    set({ fresh: await stateOf(id).catch(() => state.fresh), models: null });
    await loadProviders();
    throw e;
  });
  if (service.key || service.baseURL) {
    const check = await checkService(service.provider);
    // Without a network a right address is not to be found either.
    if (check?.result === "key_refused" || (check?.result === "wrong_address" && typed)) throw new Refusal(check);
  }
  set({ fresh, models: null });
  await loadProviders();
  renew(); // the other processes still have the old key
  set({ tasks: state.tasks.map((t) => ({ ...t, mended: true })) });
  return fresh.provider === service.provider;
}
