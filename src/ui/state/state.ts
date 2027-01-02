// The window's state: what it is, who hears of a change, and the few ways to look at it. Only `set` writes it.

import { useSyncExternalStore } from "react";
import type { Boot, Bridge, Changes, FileChange } from "../../shared/bridge.ts";
import type { Comment } from "../../shared/comments.ts";
import type { ComputerNow } from "../../shared/computer.ts";
import type { Config, Memory } from "../../shared/config.ts";
import type { Place } from "../../shared/picked.ts";
import type {
  AgentEvent,
  AgentState,
  BackgroundCommand,
  Effort,
  ModelEntry,
  ProviderEntry,
  SessionMeta,
  SkillEntry,
} from "../../shared/protocol.ts";
import type { Packed } from "../compose/tokens.ts";
import type { Kept } from "../crew/before.ts";
import { ALONE, type Swarm } from "../crew/swarm.ts";
import type { Talks } from "../crew/talks.ts";
import type { Tabs } from "../pane/tabs.ts";
import { type Tree, UNOPENED } from "../pane/tree.ts";
import type { Note } from "../review/notes.ts";
import type { Stood } from "../review/tested.ts";
import type { Hint } from "../talk/after/next-step.ts";
import type { Quote } from "../talk/notes/quote-text.ts";
import { EMPTY, type Thread } from "../talk/thread.ts";
import type { Word } from "../words.ts";
import type { Chosen } from "./agents/chosen.ts";
import type { Other } from "./agents/other-makers.ts";
import type { Drawn } from "./board.ts";
import { follow as followed, type Trail } from "./trail.ts";

declare global {
  interface Window {
    studio: Bridge;
  }
}

/** The workers of a conversation that was opened again, until what they did is read. `last`: those that are drawn, as `swarm`. */
export interface Past {
  asked: AgentEvent | undefined;
  last: Kept[];
  all: Kept[];
  swarm: Swarm;
}

export interface Task {
  past?: Past;
  board?: Drawn;
  /** What was said about places on the board; absent until that is read. */
  comments?: readonly Comment[];
  id: string;
  project: string;
  /** The agent of another maker does it; absent for pure. */
  guest?: { id: string; name: string } | undefined;
  /** The first message, until the session has a name. */
  title: string;
  thread: Thread;
  swarm: Swarm;
  /** What each of its workers did and said, as far as this window has seen it. */
  talks?: Talks;
  /** What the user is writing to its workers, by name. */
  aimed?: Record<string, string>;
  state: AgentState | null;
  /** The model it goes on with once this turn is over: pure changes it only at rest. */
  next?: { model?: string; effort?: Effort };
  /** Its process runs. */
  live: boolean;
  /** It finished while another task was in front. */
  unread: boolean;
  draft: string;
  /** Words of the conversation that go out with the next message, each with the comment on it. */
  quotes: Quote[];
  /** Pictures that go out with it, as data URLs. */
  pictures: string[];
  /** Its agent uses the pages of these sites without asking, by their hosts. */
  sites?: string[];
  /** The commands that its agent has put in the background in this window, oldest first. */
  commands?: readonly BackgroundCommand[];
  /** The desktop program that its agent uses at this moment. */
  uses?: ComputerNow;
  /** What it changed since it was opened here; null where that can't be told. */
  files: FileChange[] | null;
  /** So many new files more are not among them. */
  more?: number;
  /**
   * Which changes the pane shows, once that is decided: as the user chose, or `begun`, all of them as on the page where it
   * began, until it changes a file itself.
   */
  sees?: Pane["of"] | "begun";
  /** The pane beside it, with its tabs; absent until it is opened the first time. */
  pane?: Tabs;
  /** The project's files as the pane shows them. */
  tree: Tree;
  /** Since when its conversation is being summarized because the user asked for it, in ms; 0 once that is over. */
  packing?: number;
  /** The user has stopped that, and the agent has not yet. */
  packEnds?: boolean;
  /** What the last summary left. */
  packed?: Packed;
  /** The key, the model or the conversation was changed since it failed. */
  mended?: boolean;
  /** Comments on lines of its changes, until they are sent. */
  notes?: Note[];
  /** Another agent reads its changes, or has read them. `of`: which they were (review/second-look.ts). */
  look?: Look;
  /** What its last tests ran with. */
  stood?: Stood;
  /** What to propose at its end; once in its life. */
  hint?: Hint;
}

/** How the reading of changes by another agent goes. What it found is among the notes. */
export interface Look {
  id: string;
  of: string;
  /** How many files were changed. */
  files: number;
  went: "reading" | "clean" | "failed";
  /** The file that is read now, by its name alone. */
  reads?: string;
  why?: { word: Word; detail: string };
}

/** The changes in the pane: what this task changed, or everything that is not committed. */
export interface Pane extends Changes {
  of: "task" | "all";
  /** They could not be read: why, in the words of git. */
  trouble?: string;
}

export type Page =
  | "general"
  | "keys"
  | "archived"
  | "agents"
  | "models"
  | "access"
  | "context"
  | "usage"
  | "instructions"
  | "skills"
  | "memory"
  | "servers"
  | "hooks";

/** What came of the last thing the user did with the changes of a project. */
export interface After {
  project: string;
  /** What is still being done. */
  working?: Word;
  /** The branch of a commit, or with `loose` the commit itself. */
  committed?: { branch: string; loose?: true };
  /** An undo that can still be taken back, and how many files it was. */
  undone?: { back: string; count: number };
  /** `output`: what git or a hook said, line by line. */
  trouble?: { word: Word; detail?: string; output?: string } | undefined;
}

/** What was put away a moment ago. `at`: where the project stood; `saved`: its tasks, as last read. */
export type Gone =
  | { kind: "tasks"; tasks: { session: string; title: string }[] }
  | { kind: "project"; path: string; at: number; folded: boolean; saved: SessionMeta[] | undefined }
  /** A line that was remembered, or `removed` from what is. `back`: what to ask pure for to undo it. */
  | { kind: "memory"; project: string; text: string; removed: boolean; back: Record<string, unknown> };

export interface State {
  boot: Boot | null;
  tasks: Task[];
  /** By project, what is open beside the page of a new task: the next task that begins there takes it over. */
  desks: Task[];
  /** The tree of the files stands beside one that is read, where there is room. */
  beside: boolean;
  /** The task in front, or null for the new-task page. */
  open: string | null;
  /** The worker of that task whose conversation is shown in its place; "" for none. */
  worker: string;
  /** The saved session that is on its way to the front; "" when none is. */
  opening: string;
  /** The project the next task starts in. */
  project: string | null;
  /** Saved sessions by project, newest first. */
  saved: Record<string, SessionMeta[]>;
  /** The task whose name is being changed. */
  naming: string;
  draft: string;
  quotes: Quote[];
  pictures: string[];
  /** The web page in which the user points at something for a message. */
  picking: string | null;
  /** What they pointed at in this page, while they say something about it: for the next message of `task`. */
  pointed: { page: string; task: string | null; text: string; picture?: string; at: Place } | null;
  /** What the next new task starts with, as its waiting process says. Null with an agent that can't tell. */
  fresh: AgentState | null;
  /** The agent of another maker that is to do it instead; null for pure. */
  chosen: Chosen | null;
  /** Whether a first process has answered, or cannot. */
  asked: boolean;
  /** Every model that can be chosen; null until a menu asked for them. */
  models: ModelEntry[] | null;
  /** Those of the agent of another maker, `of` its process. */
  theirs: { of: string; models: ModelEntry[] } | null;
  /** The model services, for the settings page; null until it asked for them. */
  providers: ProviderEntry[] | null;
  /** The agents of other makers; null until somebody asked for them. */
  others: Other[] | null;
  /** The agent's own settings, for the settings page; undefined until it has answered, null when it can't tell them. */
  config: Config | null | undefined;
  /** Why it can't: it is older than they are, or what it said. */
  untold: { older: boolean; why: string } | null;
  /** The file that they are in; "" while that is not known. */
  configFile: string;
  /** Why the last thing the user asked for did not happen. */
  trouble: string;
  /** The settings page shown instead of a task, or null. */
  settings: Page | null;
  /** The row of that page that was searched for, until it is on screen. */
  sought: string;
  /** The changes as last read, for the task in front; null before that. */
  review: Pane | null;
  /** What the user has just opened in the pane is to take the keyboard: the search, or a terminal. */
  seek: boolean;
  /** The window has no room for the sidebar beside the conversation; and whether it lies over it for the moment. */
  slim: boolean;
  /** There is room for the overview beside the conversation. */
  roomy: boolean;
  aside: boolean;
  /** The search box is open. */
  finding: boolean;
  /** Where words are looked for: a conversation, by the task and its worker, or a file in the pane, by its tab; "" for nowhere. */
  within: string;
  /** What was looked for last, there or in a file. */
  wanted: string;
  /** Words that a search found in a conversation, until it is in front and shows them. */
  spot: { session: string; words: string[] } | null;
  /** Where the user has been, for going back and forward. */
  trail: Trail;
  /** While that can be taken back at once. */
  gone: Gone | null;
  /** The skills of one place (see `placeOf`), as last read. */
  skills: { of: string; list: SkillEntry[] } | null;
  /** What pure remembers, by project, as last read. */
  memory: Record<string, Memory>;
  /** This pure can summarize a conversation when it is asked to. */
  packs: boolean;
  /** What came with the project and waits for the user to approve it. */
  waiting: { servers: number; hooks: number };
  after: After | null;
}

export let state: State = {
  boot: null,
  tasks: [],
  desks: [],
  beside: true,
  open: null,
  worker: "",
  opening: "",
  project: null,
  saved: {},
  naming: "",
  picking: null,
  pointed: null,
  quotes: [],
  pictures: [],
  draft: "",
  fresh: null,
  chosen: null,
  asked: false,
  models: null,
  theirs: null,
  providers: null,
  others: null,
  config: undefined,
  untold: null,
  configFile: "",
  trouble: "",
  settings: null,
  slim: false,
  roomy: false,
  aside: false,
  sought: "",
  review: null,
  seek: false,
  finding: false,
  within: "",
  wanted: "",
  spot: null,
  trail: { past: [], here: { open: null, worker: "", project: null }, next: [] },
  gone: null,
  skills: null,
  memory: {},
  packs: false,
  waiting: { servers: 0, hooks: 0 },
  after: null,
};

/** Nothing left of what the pane read for the task that was in front, and nothing lies over the one that comes. */
export const CLEARED = { review: null, seek: false, aside: false } as const;

const listeners = new Set<() => void>();

export const set = (change: Partial<State>): void => {
  // Whatever else comes to the front, a worker leaves it.
  state = { ...state, ...("open" in change && { worker: "" }), ...change };
  const { open, worker, project } = state;
  state.trail = followed(state.trail, { open, worker, project });
  for (const l of listeners) l();
};

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The state at this moment, for what is not drawn. */
export const now = (): State => state;

export const useStore = (): State => useSyncExternalStore(subscribe, () => state);

/** A task of a project that nothing is known of yet. */
export const blank = (id: string, project: string): Task => ({
  id,
  project,
  title: "",
  thread: EMPTY,
  swarm: ALONE,
  state: null,
  live: false,
  unread: false,
  draft: "",
  quotes: [],
  pictures: [],
  files: null,
  tree: UNOPENED,
});

const DESK = "desk ";
const swap = (list: Task[], id: string, f: (t: Task) => Task) => list.map((t) => (t.id === id ? f(t) : t));

/** Change a task, or the desk of a project, which is there from the first change on. */
export const change = (id: string, f: (t: Task) => Task) => {
  if (!id.startsWith(DESK)) return set({ tasks: swap(state.tasks, id, f) });
  const { desks } = state;
  const there = desks.some((t) => t.id === id) ? desks : [...desks, blank(id, id.slice(DESK.length))];
  set({ desks: swap(there, id, f) });
};

export const front = (s: State): Task | undefined => s.tasks.find((t) => t.id === s.open);

/** Pure has no service to ask yet. One that was chosen and is not there now is no first run. */
export const keyless = (s: State): boolean => !!s.fresh && !s.fresh.provider && !s.fresh.problem;
/** Whether the agent of another maker works in its place is only known once it is known which there are. */
export const needsKey = (s: State): boolean => keyless(s) && !s.chosen && (!!s.others || !s.boot?.settings.guest);

/** How the agent stands that the message box writes to: the one of the task in front, or of the next one. */
export const agentAt = (s: State): AgentState | null => (s.open ? (front(s)?.state ?? null) : s.chosen ? s.chosen.state : s.fresh);

/** What the pane is beside: the task in front, or on the page of a new task the desk of its project. */
export function atHand(s: State): Task | undefined {
  if (s.open) return front(s);
  if (!s.project || s.opening || s.boot?.problem || needsKey(s)) return undefined;
  const id = DESK + s.project;
  return s.desks.find((t) => t.id === id) ?? blank(id, s.project);
}

/** All that can have a pane. */
export const withPanes = (s: State): Task[] => [...s.tasks, ...s.desks];

/** One part of the state. Its reader is drawn again only when that is another one. */
export const usePart = <T>(of: (s: State) => T): T => useSyncExternalStore(subscribe, () => of(state));

/** The project of what is at hand. Its reader is drawn again only when that is another one. */
export const useProject = (): string | undefined => useSyncExternalStore(subscribe, () => atHand(state)?.project);

export const taskOf = (id: string) => state.tasks.find((t) => t.id === id);

/** Whether a task stands above the projects. */
export const isPinned = (s: State, t: Task): boolean => !!t.state?.session && !!s.boot?.settings.pinned.includes(t.state.session);

/** Whether a task can be put away: it is saved, and nothing goes on in it. */
export const restful = (t: Task): boolean => !!t.state?.session && !t.thread.running && !t.packing;

/** Whether a command goes on in its background: that ends with its process. */
export const hasCommand = (t: Task): boolean => !!t.commands?.some((c) => !c.endedAt);

/** The words of an error from the main process, without the name of the call that Electron puts before them. */
export const reason = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '\w+': (Error: )?/, "");
