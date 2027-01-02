// What the user says: the draft with its quotes and pictures, sending it, and the answers to the agent's questions.

import { hostOf } from "../../../shared/address.ts";
import { isBoard } from "../../../shared/picked.ts";
import { wordsOf } from "../../review/notes.ts";
import { stopLook } from "../../review/second-look.ts";
import { type Quote, withPictures, withQuotes } from "../../talk/notes/quote-text.ts";
import { asked, leftOver, replied, unanswered } from "../../talk/notes/side-questions.ts";
import { forAgent, MOST, picturesOf } from "../../talk/pictures/pictures.ts";
import { type Ask, answered, EMPTY, ended, halt, type Item, keptBack, sent, takenBack, unsent } from "../../talk/thread.ts";
import { langOf, translator } from "../../words.ts";
import { stateOf } from "../agents/calls.ts";
import { stay, takeChosen } from "../agents/chosen.ts";
import { awake, bringUp, nameless, sized, take } from "../agents/processes.ts";
import { comment } from "../comments.ts";
import { agentAt, atHand, blank, change, front, reason, restful, type State, set, state, type Task, taskOf } from "../state.ts";
import { makeWay, uncover } from "../view.ts";
import { mark, marked } from "./marks.ts";
import { addProject } from "./tasks.ts";

export const type = (text: string): void => {
  if (state.open) change(state.open, (t) => ({ ...t, draft: text }));
  else set({ draft: text });
};

/** Take words into the next message, of this task or of the new one, with the comment on them. */
export const quote = (task: string | null, one: Quote): void => setQuotes(task, (q) => [...q, one]);

/** Take the board into the next message, in the place of how it was before. */
export async function quoteBoard(task: string | null, text: string, drawn: File | null): Promise<void> {
  const [picture] = drawn ? await picturesOf([drawn]) : [];
  setQuotes(task, (all) => [...all.filter((q) => !isBoard(q.text)), { text, words: "", ...(picture && { picture }) }]);
}

/** Takes along what was just sketched, where that is not done yet. */
let coming: (() => Promise<void>) | null = null;
let waiting = false;
/** What is sent from now on waits for this first; null: there is nothing to wait for. */
export const beforeSending = (take: (() => Promise<void>) | null): void => {
  coming = take;
};

/** Nothing is on the board any more that has to be shown. */
export const unquoteBoard = (task: string | null): void => setQuotes(task, (all) => all.filter((q) => !isBoard(q.text)));

/** Write another comment on the words quoted at this place. */
export function requote(i: number, words: string): void {
  const { comment: id } = (front(state) ?? state).quotes[i] ?? {};
  const of = atHand(state);
  // A comment on the board reads as it will be sent.
  if (id && of) comment(of.id, { does: "reword", id, text: words });
  setQuotes(state.open, (all) => all.map((q, at) => (at === i ? { ...q, words } : q)));
}

export const unquote = (i: number): void => setQuotes(state.open, (all) => all.toSpliced(i, 1));

/** That comment on the board does not go out. */
export const unquoteComment = (task: string | null, id: string): void => setQuotes(task, (all) => all.filter((q) => q.comment !== id));

function setQuotes(id: string | null, f: (all: Quote[]) => Quote[]): void {
  if (id) change(id, (t) => ({ ...t, quotes: f(t.quotes) }));
  else set({ quotes: f(state.quotes) });
}

/** Add pictures to the next message, of the task in front or of the new one; what is too many stays out. */
export async function addPictures(files: Iterable<File>): Promise<void> {
  const { open } = state;
  const more = await picturesOf(files);
  setPictures(open, (p) => [...p, ...more].slice(0, MOST));
}

export const dropPicture = (i: number): void => setPictures(state.open, (p) => p.toSpliced(i, 1));

function setPictures(id: string | null, f: (p: string[]) => string[]): void {
  if (id) change(id, (t) => ({ ...t, pictures: f(t.pictures) }));
  else set({ pictures: f(state.pictures) });
}

/** The way of a message to a process that may still have to start; the user may stop the task before it is there. */
interface Way {
  stopped: boolean;
  /** Settled once it is there, or given up. */
  out: Promise<void>;
}
/** By task, only while the agent has nothing to do for it yet. */
const ways = new Map<string, Way>();

/** Once the agent has the message that a task began with, or that one was given up. */
export const arrived = async (id: string): Promise<void> => ways.get(id)?.out;

/** Send a message once `ready` is done, unless the task was stopped meanwhile. `failed`: it can't be sent. */
async function deliver(
  { id, thread }: Task,
  ready: () => Promise<void>,
  { text, pictures }: { text: string; pictures: readonly string[] },
  failed: (why: string) => void,
): Promise<void> {
  const before = ways.get(id);
  // A message that begins a turn leaves the last try behind, which may still have its failure to tell.
  if (before && !thread.running) before.stopped = true;
  let out = () => {};
  const way = before && thread.running ? before : { stopped: false, out: new Promise<void>((done) => (out = done)) };
  if (!thread.running) ways.set(id, way);
  try {
    await marked(id);
    await ready();
    if (!way.stopped) window.studio.send(id, { type: "prompt", content: text, ...forAgent(pictures) });
  } catch (e) {
    if (!way.stopped) failed(reason(e));
  }
  if (ways.get(id) === way) ways.delete(id);
  out();
}

/** Send what is typed: to the task in front, or as the first message of a new one. */
export async function submit(): Promise<void> {
  if (waiting) return;
  if (coming) {
    waiting = true;
    await coming().finally(() => {
      waiting = false;
    });
  }
  const now = front(state);
  if (now && !now.guest && /^\/btw(\s|$)/.test(now.draft)) return askBeside(now);
  const words = (now ? now.draft : state.draft).trim();
  const { quotes } = now ?? state;
  const text = withQuotes(quotes, words);
  const pictures = withPictures(quotes, (now ?? state).pictures);
  const board = quotes.filter((q) => isBoard(q.text));
  if (!words && board.length === quotes.length && !(now ?? state).pictures.length) return;
  const said = quotes.flatMap((q) => q.comment ?? []);
  const of = atHand(state);
  if (said.length && of) comment(of.id, { does: "sent", ids: said });
  if (now) {
    makeWay();
    return say(now, text, pictures, { draft: "", quotes: [], pictures: [] });
  }
  await begin(text, pictures, {}, { draft: "", quotes: [], pictures: [] });
}

/**
 * Begin a task with a message. It takes over what is open beside the page of a new task, but for `left`; `taken` is what
 * that page has no more.
 */
export async function begin(
  text: string,
  pictures: readonly string[],
  left: Partial<Task> = {},
  taken: Partial<State> = {},
): Promise<void> {
  set({ trouble: "" });
  // The first message may come before the first folder.
  if (!state.project) await addProject();
  const { project } = state;
  if (!project) return;
  makeWay();
  const desk = atHand(state);
  if (desk) stopLook(desk); // the task is about to change what is being read
  // The task is there at once, also when its process still has to start.
  const { chosen } = state;
  const { id, started, first } = takeChosen() ?? take();
  mark({ id, project }, first);
  nameless.set(id, 2);
  const fresh = agentAt({ ...state, open: null });
  const guest = chosen && { guest: { id: chosen.id, name: chosen.name } };
  const title = wordsOf(text).replace(/\s+/g, " ").trim().slice(0, 80) || "…";
  const task: Task = { ...(desk ?? blank("", project)), ...left, ...guest, look: undefined, id, title, state: fresh, live: true };
  if (desk?.pane?.row.some((tab) => tab.kind === "changes")) task.sees = "begun";
  set({
    ...taken,
    chosen: null,
    desks: state.desks.filter((d) => d.project !== project),
    tasks: [...state.tasks, { ...task, thread: sent(EMPTY, text, pictures) }],
  });
  // Its agent can use the pages that are beside it now.
  for (const tab of task.pane?.row ?? []) if (tab.kind === "web") window.studio.ownPage(tab.id, id);
  bringUp(id);
  stay();
  const begun = async () => {
    try {
      await started;
    } catch (e) {
      change(id, (t) => ({ ...t, live: false }));
      throw e;
    }
    const now = await first;
    if (now) change(id, (t) => ({ ...t, state: t.state ?? now }));
  };
  await deliver(task, begun, { text, pictures }, (why) => change(id, (t) => ({ ...t, thread: ended(t.thread, why, "unstarted") })));
}

/**
 * Say something to a task, whether it runs or not. `without`: what the task is left with once the message took in what
 * the user wrote for it. When it can't go out it stays in the conversation as not sent, and only there.
 */
export async function say(task: Task, text: string, pictures: readonly string[], without: Partial<Task> = {}): Promise<void> {
  set({ trouble: "" });
  // The agent of another maker has no such way: what is said meanwhile waits its turn.
  const queues = state.boot?.settings.meanwhile === "queue" && !task.guest;
  // For ours a message that is sent goes into the task, so one that is to wait for its end stays here (see send-now.ts). A task
  // that only waits answers at once itself: nothing is left that the message could wait for, and nobody has to answer before it.
  const busy = task.thread.running && !task.thread.waits;
  if (busy && queues) {
    change(task.id, (t) => ({ ...t, ...without, thread: keptBack(t.thread, text, pictures) }));
    return;
  }
  if (busy && !task.guest && !silent) return interject(task, text, pictures, without);
  if (!task.thread.running) mark(task);
  change(task.id, (t) => ({ ...t, ...without, thread: sent(t.thread, text, pictures) }));
  const failed = (why: string) => change(task.id, (t) => ({ ...t, thread: ended(t.thread, why, "unstarted") }));
  await deliver(task, () => awake(task), { text, pictures }, failed);
}

/** Also one that never got to begin. */
export const canGoOn = (task: Task): boolean => restful(task) || (!task.thread.running && !task.packing && !!unsent(task.thread));

/**
 * Let a task that failed go on. What the agent took in and every finished step are in its conversation already, so that
 * sending the message again would say it twice: the agent is told to continue. What it never got goes out again. What
 * is being typed stays.
 */
export async function goOn(id: string): Promise<void> {
  const task = taskOf(id);
  if (!task || !canGoOn(task) || again(task)) return;
  return say(task, translator(langOf(state.boot))("继续"), []);
}

/** Send what the agent never got once more: the last, or what `note` tells the end of. False when there is nothing. */
export function again(task: Task, note?: Item): boolean {
  const lost = unsent(task.thread, note);
  if (!lost) return false;
  const thread = lost.rest;
  change(task.id, (t) => ({ ...t, thread }));
  void say({ ...task, thread }, lost.text, lost.pictures);
  return true;
}

/** This agent is from before `aside`: a message sent while it works waits its turn. */
let silent = false;

let asideCount = 0;

/** Send a message while a task runs: it is answered at once, and the task gets it too. */
async function interject(task: Task, text: string, pictures: readonly string[], gone: Partial<Task>): Promise<void> {
  const mine = ++asideCount;
  change(task.id, (t) => ({ ...t, ...gone, thread: asked(t.thread, mine, text, pictures) }));
  try {
    await awake(task);
    await marked(task.id);
    await arrived(task.id); // never before the message that the task began with
    // It went out another way meanwhile (see send-now.ts).
    if (!taskOf(task.id)?.thread.asides.some((a) => a.id === mine)) return;
    const reply = await window.studio.ask(task.id, {
      type: "aside",
      req: -mine,
      content: text,
      steer: true,
      stream: true,
      ...forAgent(pictures),
    });
    // Stopped before the task got it: said and answered all the same.
    const words = String(reply.text ?? "");
    change(task.id, ({ thread, ...t }) => {
      if (reply.steered === false) return { ...t, thread: leftOver(thread, mine, words) };
      // By then the task did nothing but wait: it has the message and answers itself.
      const alone = !words && thread.running && thread.asides.some((a) => a.id === mine);
      return { ...t, thread: alone ? sent(unanswered(thread, mine), text, pictures) : replied(thread, mine, words) };
    });
  } catch (e) {
    const why = reason(e);
    const old = why.startsWith("unknown type");
    if (old) silent = true;
    const { thread } = taskOf(task.id) ?? {};
    if (!thread) return;
    // Without an answer the task has the message all the same, unless there was no task or no such request.
    const waits = thread.asides.some((a) => a.id === mine);
    const again = waits && (old || why === "nothing is running");
    if (again && !thread.running) mark(task);
    change(task.id, (t) => {
      const rest = unanswered(t.thread, mine);
      return { ...t, thread: waits ? sent(rest, text, pictures) : rest };
    });
    if (again) await marked(task.id);
    if (again) window.studio.send(task.id, { type: "prompt", content: text, ...forAgent(pictures) });
  }
}

/** Ask about the conversation without adding to it, while the task works or rests. */
async function askBeside(task: Task): Promise<void> {
  const { draft, quotes, pictures } = task;
  const words = draft.slice("/btw".length).trim();
  if (!words) return;
  uncover();
  const mine = ++asideCount;
  const text = withQuotes(quotes, words);
  const shown = withPictures(quotes, pictures);
  change(task.id, (t) => ({ ...t, draft: "", quotes: [], pictures: [], thread: asked(t.thread, mine, text, shown, true) }));
  try {
    await awake(task);
    const reply = await window.studio.ask(task.id, {
      type: "aside",
      req: -mine,
      content: text,
      stream: true,
      ...forAgent(shown),
    });
    if (typeof reply.text !== "string" || !reply.text) throw new Error(translator(langOf(state.boot))("没有回答"));
    const answer = reply.text;
    change(task.id, (t) => ({ ...t, thread: replied(t.thread, mine, answer) }));
  } catch (e) {
    // To be asked again, unless something else is being written by now.
    change(task.id, (t) => ({
      ...t,
      thread: unanswered(t.thread, mine),
      ...(!t.draft && !t.quotes.length && !t.pictures.length && { draft, quotes, pictures }),
    }));
    set({ trouble: reason(e) });
  }
}

/** Stop what runs in front. It is shown at once: until the agent has stopped, one sees that it is about to. */
export const interrupt = (): void => {
  const id = state.open;
  const way = id && ways.get(id);
  if (way) {
    way.stopped = true;
    ways.delete(id);
    change(id, (t) => ({ ...t, thread: takenBack(t.thread) }));
  } else if (id) {
    // Not before the message that may still be on its way.
    void marked(id).then(() => window.studio.send(id, { type: "interrupt" }));
    change(id, (t) => ({ ...t, thread: halt(t.thread) }));
  }
};

/**
 * Yes or no. `way`: not just this once, but as the agent of another maker calls it. `always` also allows what the ask's rule covers from now on; `reason` tells the agent why not. `site`: from
 * now on this task uses the pages of this site unasked. pure knows no sites, so that stays with the window.
 */
export function approve(
  task: string,
  ask: Ask,
  allow: boolean,
  { site, ...more }: { always?: true; reason?: string; site?: string; way?: string } = {},
): void {
  window.studio.send(task, { type: "approve", id: ask.id, allow, ...more });
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id), ...(site && { sites: [...(t.sites ?? []), site] }) }));
  // Allowing all edits is a mode of its own: show it.
  if (more.always)
    void stateOf(task).then(
      (now) => change(task, (t) => ({ ...t, state: sized(t.state, now) })),
      () => {},
    );
}

/** Say yes to what is asked about pages of sites that the user has allowed for this task. Not while a plan is made: then each asks. */
export function goAlong({ id, thread, state, sites = [] }: Task): void {
  if (state?.mode === "plan") return;
  for (const ask of thread.asks)
    if (ask.kind === "approve" && ask.deed && !ask.deed.accept && sites.includes(hostOf(ask.deed.at))) approve(id, ask, true);
}

/** Answers per question, or null to let the agent decide. */
export function answer(task: string, ask: Ask, answers: string[][] | null): void {
  window.studio.send(task, { type: "answer", id: ask.id, ...(answers ? { answers } : {}) });
  change(task, (t) => ({ ...t, thread: answered(t.thread, ask.id) }));
}
