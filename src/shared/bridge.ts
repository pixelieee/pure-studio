// What the window may ask of the main process, and nothing else: preload.ts exposes exactly this as `window.studio`.
import type { AgentLine } from "./protocol.ts";

export type Theme = "system" | "light" | "dark";
export type Lang = "system" | "zh" | "en";

/** The app's own settings, kept in its data folder. The agent's settings stay with the agent. */
export interface Settings {
  projects: string[];
  theme: Theme;
  lang: Lang;
  /** Sessions put out of sight; the agent's files stay as they are. */
  archived: string[];
  /** Sessions that stand above the projects, the latest pinned first. */
  pinned: string[];
  /** Say when a task needs the user or is over, while another window is in front. */
  notify: boolean;
}

export interface Boot {
  settings: Settings;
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

/** Lines of one task's process, in order. `ended` is the last thing said about a task. */
export interface TaskNews {
  task: string;
  lines: AgentLine[];
  ended?: string;
}

/** What a task's shell wrote, or that it is gone. */
export interface ShellNews {
  task: string;
  text?: string;
  ended?: true;
}

export interface Bridge {
  boot(): Promise<Boot>;
  save(settings: Settings): Promise<void>;
  /** Ask for a folder; its path, or null when dismissed. */
  pickProject(): Promise<string | null>;
  /** Start a process in a project, or with "" in the app's own folder. Its lines arrive through onNews. */
  start(task: string, project: string): Promise<void>;
  /** Send a message that has no reply (prompt, steer, approve, answer, interrupt). */
  send(task: string, message: Record<string, unknown>): void;
  /** Send a request and wait for its reply; rejects with the agent's error message. */
  ask(task: string, message: Record<string, unknown>): Promise<Record<string, unknown>>;
  stop(task: string): Promise<void>;
  /** Remember the project as it is now; "" where git can't. */
  mark(project: string): Promise<string>;
  /** What changed since a mark of this run, or without one since the last commit. */
  changes(project: string, since?: string): Promise<FileChange[]>;
  /** Put files back to how they were at a mark, or without one at the last commit. Only what was shown is touched. */
  undo(project: string, shown: Shown[], since?: string): Promise<Undone>;
  /** Take the last undo back, by its name; once, and only while its files are as it left them. */
  takeBack(project: string, back: string): Promise<Undone>;
  /** What to know before a commit of these files, of the changes since a mark or since the last commit. */
  aboutCommit(project: string, files: string[], since?: string): Promise<AboutCommit>;
  /** Commit exactly the changes that were shown. The repository's hooks run, which may take its time. */
  commit(project: string, shown: Shown[], message: string, since?: string): Promise<Committed>;
  /** What is in a folder of a project, by its path there; "" is the project itself. Git's ignored files are left out. */
  list(project: string, folder: string): Promise<Folder>;
  /** A file of a project, by its path there. Rejects for what lies outside, also behind a link. */
  read(project: string, file: string): Promise<FileContent>;
  /** Show a project's folder in the system's file manager, or a file of it in its folder. */
  reveal(project: string, file?: string): Promise<void>;
  /** Start a shell for a task in its project; one that it has goes. What it writes arrives through onShell. */
  openShell(task: string, project: string, cols: number, rows: number): Promise<void>;
  writeShell(task: string, text: string): void;
  sizeShell(task: string, cols: number, rows: number): void;
  /** So many characters are drawn: a shell that writes faster than the window draws waits for this. */
  drawnShell(task: string, count: number): void;
  /** End a task's shell, with what runs in it. */
  closeShell(task: string): void;
  onShell(listener: (news: ShellNews) => void): () => void;
  /** Tell the user about a task, unless this window is in front. */
  notify(task: string, title: string, body: string): void;
  /** The user clicked what was told about a task. */
  onCalled(listener: (task: string) => void): () => void;
  onNews(listener: (news: TaskNews[]) => void): () => void;
}
