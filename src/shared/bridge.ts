// What the window may ask of the main process, and nothing else: preload.ts exposes exactly this as `window.studio`.

import type { Board, BoardChange } from "./board.ts";
import type { Comment, CommentDeed } from "./comments.ts";
import type { ComputerNews, ComputerPicture } from "./computer.ts";
import type { OtherAgent, Standing } from "./guests.ts";
import type { OwnAskNews, TypedLogin } from "./own-asks.ts";
import type { Source } from "./page-data.ts";
import type { Picked } from "./picked.ts";
import type { AgentLine, Effort, Mode, SessionMeta } from "./protocol.ts";

export type Theme = "system" | "light" | "dark";
export type Lang = "system" | "zh" | "en";
/** How large everything in the window is drawn; 1 is the size it was made for. */
export const SIZES = [0.9, 1, 1.1, 1.25] as const;
export type Size = (typeof SIZES)[number];
/** How large code can be, in px; it was made for 12.5. */
export const CODE_SIZES = [11, 12, 12.5, 13, 14, 15, 16] as const;
/** How wide the sidebar can be, in px, and how wide it is at first. */
export const SIDE = { least: 220, usual: 264, most: 400 } as const;
/** Why the user is told about a task: it needs them, or it is over. */
export type Notice = "waiting" | "over";

/** The app's own settings, kept in its data folder. The agent's settings stay with the agent. */
export interface Settings {
  projects: string[];
  /** The one that was worked in last. */
  last: string;
  theme: Theme;
  lang: Lang;
  /** Projects whose tasks are folded away in the sidebar. */
  folded: string[];
  /** How the sidebar arranges the tasks: under their projects, or all in one list, the latest first. */
  sideBy: "project" | "time";
  /** Sessions put out of sight; the agent's files stay as they are. */
  archived: string[];
  /** Sessions that stand above the projects, the latest pinned first. */
  pinned: string[];
  size: Size;
  /** The font of code and terminals; "" for the app's own. */
  codeFont: string;
  /** How large code and terminals are, in px. */
  codeSize: (typeof CODE_SIZES)[number];
  /** The palette of code by day, and at night; "" is the app's own. */
  codeColours: string;
  nightColours: string;
  /** The chords the user gave to shortcuts, by their ids (ui/keys.ts): several with a space between, "" for none any more. */
  keys: Record<string, string>;
  /** The models used last ("service/id"), the latest first, each with how hard it thought. */
  models: { model: string; effort?: Effort }[];
  sideWidth: number;
  sideOpen: boolean;
  /** The overview of a task stands beside the conversation, where there is room for it. */
  glance: boolean;
  /** What to tell the user while another window is in front. */
  notify: Record<Notice, boolean>;
  /** What the agent of a new task may do unasked. */
  mode: Mode;
  /** The agents may use the web tabs of their tasks. */
  browse: boolean;
  /** What Enter does in the message box: send, or break the line, and then Ctrl+Enter sends. */
  enter: "send" | "line";
  /** What becomes of a message sent while the task works: an answer at once, or its turn after the task. */
  meanwhile: "answer" | "queue";
  /** The work of a turn stays open when it is over. */
  unfold: boolean;
  /** The computer does not go to sleep while a task runs. */
  awake: boolean;
  /** Closing the window while tasks run only puts it out of sight. */
  stay: boolean;
  /** How wide the pane beside a task is, in CSS pixels; 0 for half of the page. */
  pane: number;
  /** The shell of the terminals, by its id in `Boot.shells`; "" for the first of them. */
  shell: string;
  /** The agent of another maker that does the tasks while pure has no service to ask, by its id; "" for none. */
  guest: string;
  /** The model that writes down what the user says, as <service>/<model>; "" for no speaking. */
  voice: string;
  /** What may be proposed at the end of a task. */
  hints: Record<Proposal, boolean>;
  /** How often such a line was closed since it last asked; the second time it asks whether to go on with that kind. */
  waved: Record<Proposal, number>;
  /** Sessions that had such a line: none gets a second one. */
  hinted: string[];
}

/** `tidy`: put a task away, its changes are committed. `long`: go on in a new one, the conversation is long. */
export type Proposal = "tidy" | "long";

export interface Boot {
  settings: Settings;
  /** The version of this app. */
  version: string;
  /** The shells found on this computer, the preferred one first. */
  shells: { id: string; name: string }[];
  locale: string;
  platform: string;
  /** Why no agent can be started, or null. */
  problem: string | null;
}

export interface FileChange {
  path: string;
  /** Its path before, when it was renamed. */
  from?: string;
  /** Names exactly this change: another one before or after it on the disk gives another name. */
  id: string;
  /** Whether the file was there before, and whether it is there now. */
  was: boolean;
  is: boolean;
  binary?: true;
  /** Not a file but a repository of its own. */
  repository?: true;
  /** It is a change of the task, but the last commit has it already. */
  committed?: true;
  /** Unified diff text of this file, without the header; empty for a binary file, and where no line changed. */
  diff: string;
  added: number;
  removed: number;
}

/** The changes of a project. */
export interface Changes {
  files: FileChange[];
  /** So many new files more are not among them, as nobody would read them all. */
  more?: number;
  /** The folder is in no git repository, so nobody knows what changed. */
  bare?: true;
}

/** Said in place of git's words when the system could not start it, so that nothing was done. */
export const GIT_UNSTARTED = "git could not be started";

/** One change the window has shown, for doing something with exactly that. */
export type Shown = Pick<FileChange, "path" | "id">;

/**
 * What came of an undo. `back`: its name, for taking it back. Only after "done" was anything changed:
 * `stale`: the files are not as they were shown; `blocked`: something at this path is not ours to touch;
 * `merging`: a merge waits for the user; `uncommitted`: there is no commit to go back to; `failed`: why, in the
 * words of git or the system. `copies`: even that could not be put right, and here the files are kept.
 */
export type Undone =
  | { kind: "done"; back: string }
  | { kind: "stale" | "merging" | "uncommitted" }
  | { kind: "blocked"; path: string }
  | { kind: "failed"; why: string; copies?: string };

/** Where a repository stands, as in `AboutCommit`, and where else it can go. `elsewhere`: another folder works on this one. */
export interface Branches extends Pick<AboutCommit, "branch" | "loose"> {
  names: { name: string; elsewhere?: string }[];
}

/**
 * What came of going to another branch. `name`: no branch can be called so; `taken`: there is one already;
 * `unsaved`: changes that are not committed would be lost; `failed`: why, in git's words.
 */
export type Switched = { kind: "done" | "name" | "taken" | "unsaved" } | { kind: "failed"; why: string };

/** What the user should know before a commit. */
export interface AboutCommit {
  /** The branch it goes to; with `loose` there is none, and this is the commit it follows. */
  branch: string;
  loose?: true;
  /** How many of the files hold changes from before the task too, which go along. */
  mixed: number;
}

/**
 * What came of a commit. Only "done" made one: `stale`: the files are not as they were shown; `merging`: a merge waits
 * for the user; `busy`: another git is at work; `nobody`: git has no name and address for the user; `hook`: a hook
 * of the repository said no; `why`: what it or git said.
 */
export type Committed =
  | { kind: "done"; branch: string; loose?: true }
  | { kind: "stale" | "merging" | "busy" | "nobody" }
  | { kind: "blocked"; path: string }
  | { kind: "hook" | "failed"; why: string };

/** One folder of a project: folders first. `more`: how many did not fit. */
export interface Folder {
  entries: { name: string; folder: boolean }[];
  more: number;
}

/** A file as it can be shown; the size of what can't be is in bytes. */
export type FileContent =
  | { kind: "text"; text: string }
  | { kind: "picture"; url: string }
  | { kind: "big" | "binary"; size: number }
  | { kind: "gone" };

/** What became of a text that was to be written. `changed`: somebody else wrote it meanwhile, so it was left as it is. */
export type Kept = "saved" | "changed" | "gone";

/** What a command in the background has printed. `cut`: it printed more before that. */
export interface CommandOutput {
  text: string;
  cut: boolean;
}

/** Lines of one task's process, in order. `ended` is the last thing said about a task. */
export interface TaskNews {
  task: string;
  lines: AgentLine[];
  ended?: string;
}

/**
 * What a shell wrote, or that it is gone: by itself, or because it was closed. `runs`: the program in front in it, where
 * the system tells; on Windows the title that it writes says so.
 */
export interface ShellNews {
  shell: string;
  text?: string;
  runs?: string;
  ended?: "itself" | "closed";
}

/** Why a page did not open: nobody answers there, no such name, no network, no answer in time, no valid certificate. */
export type PageFailure = "refused" | "unknown" | "offline" | "slow" | "unsafe" | "crashed" | "other";

/** An address that was opened, and the title its page had; "" when it told none. */
export interface Visit {
  url: string;
  title: string;
}

/** Another agent of this computer that has skills. */
export interface SkillSource {
  name: string;
  count: number;
}
/** A skill that could be brought in. */
export interface FoundSkill {
  name: string;
  description: string;
  /** Its SKILL.md, or the beginning of a very long one. */
  text: string;
  /** The files that would be copied, by their paths in it. */
  files: string[];
  /** The agent has one in a folder of this name. */
  there: boolean;
  /** One above it in the list has the same name. */
  twin: boolean;
  /** Too much to be a skill: it can't be brought in. */
  big: boolean;
}
export interface SignInSources {
  open: string[];
  closed: string[];
}
/** A site that another browser has cookies of, and how many. */
export interface SignInSite {
  site: string;
  count: number;
}
/** How many sites were brought in; `partly`: those of which something was refused. */
export interface BroughtIn {
  sites: number;
  partly: string[];
}

/** A server on this computer, and the program that it is. */
export interface LocalServer {
  url: string;
  program: string;
}

/** How a web page in a tab stands. */
export interface PageNow {
  /** Where it is; "" before the first address. */
  url: string;
  title: string;
  loading: boolean;
  /** Whether there is a page to go back to, and forward. */
  back: boolean;
  forward: boolean;
  failed?: PageFailure | undefined;
  /** The agent opened it for itself, in this turn. Every other one is the user's. */
  led?: boolean;
}

/** A login that the user has saved for agents to fill in: at which site, such as "https://example.com", and the name there. */
export interface SavedLogin {
  site: string;
  name: string;
}

/** What is told of the pages, each by the name that the window gave it. */
export type PageNews =
  | { kind: "now"; page: string; now: PageNow }
  /**
   * An address wants a tab: from a link of the window, or `from` a page. `behind`: that one stays in front. `page`: it
   * is there already, by this name, and may have no address yet. `task`: the agent of this task opened it, for
   * itself.
   */
  | { kind: "open"; address: string; from?: string; behind?: true; page?: string; task?: string }
  /** A page has closed itself. `opener`: the one that opened it, which waits for that. */
  | { kind: "closed"; page: string; opener?: string }
  /** Something was to be downloaded, which does not happen here. */
  | { kind: "download"; address: string }
  /** One of the window's keys was pressed in a page. */
  | { kind: "key"; key: string };

export type PageAct = "back" | "forward" | "reload" | "stop" | "focus" | "unpick" | "close";

/** Where in the window, in its CSS pixels. */
export interface PagePlace {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Bridge {
  boot(): Promise<Boot>;
  save(settings: Settings): Promise<void>;
  /** Ask for a folder; its path, or null when dismissed. */
  pickProject(): Promise<string | null>;
  /** Makes a folder that was dropped on the window a project. Null when it is none, or did not come from a drop. */
  dropProject(folder: File): Promise<string | null>;
  /**
   * Makes the folder of a saved conversation a project, and says which it is. The window names the conversation, not the
   * folder: `agent`, one of its processes, has to know it from the last `days`. Null when the folder is gone.
   */
  adoptTask(agent: string, session: string, days: number, looks?: boolean): Promise<string | null>;
  /**
   * Start a process in a project, or with "" in the app's own folder. Its lines arrive through onNews. `reads`: one that
   * can read files and nothing else, and whose conversation is not saved. `guest`: the agent of another maker, by its
   * id; it takes the same messages, and refuses those that it has nothing for.
   */
  start(task: string, project: string, reads?: boolean, guest?: string): Promise<void>;
  /** The agents of other makers that this app can talk to, and which of them are on this computer. Starts none. */
  otherAgents(): Promise<OtherAgent[]>;
  /** Asks one of them for its version and whether somebody is signed in, which may take seconds. */
  agentStanding(id: string): Promise<Standing>;
  /** Starts its maker's own sign-in; ends when that is over, however it went. */
  signInAgent(id: string): Promise<void>;
  /** Has its maker's own program sign out, for all that use it on this computer; ends when that is over. */
  signOutAgent(id: string): Promise<void>;
  /** Stops either. */
  stopSignIn(id: string): void;
  /** The conversations that this app had with them in a project. */
  guestTasks(project: string): Promise<SessionMeta[]>;
  /** Send a message that has no reply (prompt, steer, approve, answer, interrupt). */
  send(task: string, message: Record<string, unknown>): void;
  /** Send a request and wait for its reply; rejects with the agent's error message. */
  ask(task: string, message: Record<string, unknown>): Promise<Record<string, unknown>>;
  stop(task: string): Promise<void>;
  /** Remember the project as it is now; "" where git can't. */
  mark(project: string): Promise<string>;
  /** What changed since a mark of this run, or without one since the last commit. */
  changes(project: string, since?: string): Promise<Changes>;
  /** Put files back to how they were at a mark, or without one at the last commit. Only what was shown is touched. */
  undo(project: string, shown: Shown[], since?: string): Promise<Undone>;
  /** Take the last undo back, by its name; once, and only while its files are as it left them. */
  takeBack(project: string, back: string): Promise<Undone>;
  /** What to know before a commit of these files, of the changes since a mark or since the last commit. */
  aboutCommit(project: string, files: string[], since?: string): Promise<AboutCommit>;
  /** The local branches of a project: where it is, then the one worked on last. Rejects where there is no repository. */
  branches(project: string): Promise<Branches>;
  /** The page of its repository at GitHub, or "" where it has none. */
  pageOf(project: string): Promise<string>;
  /** Go to a branch, with `make` to a new one that begins here. */
  switchBranch(project: string, name: string, make: boolean): Promise<Switched>;
  /** Commit exactly the changes that were shown. The repository's hooks run, which may take its time. */
  commit(project: string, shown: Shown[], message: string, since?: string): Promise<Committed>;
  /** What is in a folder of a project, by its path there; "" is the project itself. Git's ignored files are left out. */
  list(project: string, folder: string): Promise<Folder>;
  /** A file of a project, by its path there. Rejects for what lies outside, also behind a link. */
  read(project: string, file: string): Promise<FileContent>;
  /** `was`: the text as it was read; it is written only over that. */
  write(project: string, file: string, was: string, text: string): Promise<Kept>;
  /** Show a project's folder in the system's file manager, or a file of it in its folder. */
  reveal(project: string, file?: string): Promise<void>;
  /** Show something of the user's own, such as a skill, where it is. Only inside their home folder. */
  revealOwn(file: string): Promise<void>;
  /** A file or a folder of the window's was saved where the user wanted it: its name, or "" when that failed. */
  onSaved(listener: (name: string) => void): () => void;
  /** Show the last one of those in its folder. */
  revealSaved(): Promise<void>;
  /** Start a shell in a project, under a name of the window's; one that has the name goes. What it writes arrives through onShell. */
  openShell(shell: string, project: string, cols: number, rows: number): Promise<void>;
  writeShell(shell: string, text: string): void;
  sizeShell(shell: string, cols: number, rows: number): void;
  /** So many characters are drawn: a shell that writes faster than the window draws waits for this. */
  drawnShell(shell: string, count: number): void;
  /** End a shell, with what runs in it. */
  closeShell(shell: string): void;
  onShell(listener: (news: ShellNews) => void): () => void;
  /** Open an address of the web in a page of a task, which begins with it. `take`: the page gets the keyboard. */
  goPage(page: string, address: string, take: boolean, task: string): Promise<void>;
  actPage(page: string, what: PageAct): void;
  /** A page belongs to another task from now on: only that one's agent can use it. */
  ownPage(page: string, task: string): void;
  /** Lay a page over this place of the window, or take it out of sight. It lies above everything the window draws. */
  placePage(page: string, place: PagePlace | null): Promise<void>;
  /** What can be seen of a page: as a PNG to send, or as a data URL that stands in for it. Null when nothing can. */
  picturePage(page: string): Promise<Uint8Array | null>;
  stillPage(page: string): Promise<string | null>;
  /** The keys that stay the window's while a page has the keyboard, such as "Ctrl+W". */
  keepKeys(keys: string[]): void;
  onPage(listener: (news: PageNews) => void): () => void;
  /** The user is about to say yes to what the agent asks (`ask`), in a card that named this page of theirs and its address: for that one act. */
  lendOnce(task: string, ask: string, page: string, url: string): void;
  /** Let the user point at something in a page that is seen; null when they don't. `actPage` with "unpick" ends that. */
  pickOnPage(page: string): Promise<Picked | null>;
  /** What is on the board of a task. `session`: the name of its conversation, once that is saved. */
  readBoard(task: string, session: string | null): Promise<Board>;
  /** Hold a page of the board, or a picture of an answer, ready to run. Gives the address to show it from. */
  runPage(html: string, apart?: boolean): Promise<string>;
  /** What is in the files of a project that a page of the board names, in their order. */
  readData(project: string, files: readonly string[]): Promise<Source[]>;
  /** Pictures of pages, as SVG, with their sizes in px: one PDF with a sheet for each. */
  printPages(sheets: readonly { svg: string; w: number; h: number }[]): Promise<Uint8Array>;
  /** A whole page of HTML as a PDF on paper. It loads nothing and runs nothing. */
  printDocument(html: string): Promise<Uint8Array>;
  /** Several files at once, as a folder of that name in one that the user picks. `onSaved` tells of it, and not when they pick none. */
  saveFolder(name: string, files: readonly { name: string; data: string | Uint8Array }[]): Promise<void>;
  /** What is on the clipboard comes to where the keyboard is, as a `paste` event. */
  paste(): void;
  keepBoard(task: string, session: string | null, board: Board): Promise<void>;
  /** The agent of a task has drawn on its board. */
  onBoard(listener: (news: { task: string; change: BoardChange }) => void): () => void;
  /** What the user has said about places on the board, and what was answered. */
  readComments(task: string, session: string | null): Promise<readonly Comment[]>;
  changeComments(task: string, session: string | null, deeds: readonly CommentDeed[]): Promise<void>;
  /** The agent of a task has answered there. */
  onComments(listener: (news: { task: string; deeds: readonly CommentDeed[] }) => void): () => void;
  /** The addresses that were opened last, the last one first. */
  lastPages(): Promise<Visit[]>;
  /** The servers on this computer that may have a page to show. The system is asked each time. */
  localServers(): Promise<LocalServer[]>;
  /** Forget which web pages were opened and what they kept, and begin anew with those that are open. */
  clearPages(): Promise<void>;
  /** The other agents of this computer that have skills. */
  skillSources(): Promise<SkillSource[]>;
  /** Look at the skills of one of them, by its place in that list, or in a folder that the user is asked for; null when they pick none. */
  findSkills(source?: number): Promise<FoundSkill[] | null>;
  /** Copy these of what was found last, by their places in it, to the agent's own. Says how many. */
  bringSkills(chosen: number[]): Promise<number>;
  /** The browsers of this computer, by name: `open` can be read, `closed` keep their cookies to themselves. */
  signInSources(): Promise<SignInSources>;
  /** Read the cookies of one that is open, or of a file, and name their sites. The cookies themselves are not told. */
  readSignIns(from: { browser: number } | { text: string }): Promise<SignInSite[]>;
  /** Give the web pages what was read of these sites. */
  bringSignIns(sites: string[]): Promise<BroughtIn>;
  /** Forget what was read. */
  dropSignIns(): void;
  /** The logins that are saved, and whether this computer can keep them encrypted. Their passwords are not told. */
  savedLogins(): Promise<{ can: boolean; logins: SavedLogin[] }>;
  saveLogin(login: SavedLogin, password: string): Promise<void>;
  dropLogin(login: SavedLogin): Promise<void>;
  /** Open an address of the web in the user's own browser. */
  openOutside(address: string): Promise<void>;
  /** Tell the user about a task, unless this window is in front or they do not want to hear it. */
  notify(task: string, about: Notice, title: string, body: string): void;
  /** Whether tasks run now, and whether the computer has to stay awake for them. */
  working(on: boolean, awake: boolean): void;
  /** Bring the window that the agent of a task uses to the front. False when the system refuses. */
  showProgram(task: string): Promise<boolean>;
  /** What that window looks like, at most `side` pixels long. "same" as in the picture of that stamp; null when it gives none. */
  pictureProgram(task: string, since: string, side: number): Promise<ComputerPicture | "same" | null>;
  onComputer(listener: (news: ComputerNews) => void): () => void;
  /** What the app itself asks before an agent goes on. */
  onAsk(listener: (news: OwnAskNews) => void): () => void;
  /** Yes or no to that. `why` tells the agent why not; `chosen`: which of several things the yes is for. */
  answerAsk(id: string, allow: boolean, why?: string, chosen?: string): void;
  /** Yes to filling in a login, with what the user typed. It goes to the page, and to no agent. */
  typeLogin(id: string, typed: TypedLogin): void;
  /** The user signs in on the page by hand. */
  signInAlone(id: string): void;
  /** The user clicked what was told about a task. */
  onCalled(listener: (task: string) => void): () => void;
  onNews(listener: (news: TaskNews[]) => void): () => void;
  /** How to name a file or folder that the user dropped or chose: by its path in the project, else by its whole path. */
  pathOf(project: string, file: File): Promise<string>;
  /** Ask for a folder to name in a message, starting in the project; "" when dismissed. */
  pickFolder(project: string): Promise<string>;
  /** What a command in the background of a task has printed so far. */
  commandOutput(task: string, id: string): Promise<CommandOutput>;
  /** Files of a project whose path fits some letters, the best first, a few at most. With "" the changed ones come first. */
  findFiles(project: string, text: string): Promise<string[]>;
}
