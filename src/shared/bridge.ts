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
  /** Unified diff text of this file, without the header; empty for a binary file. */
  diff: string;
  added: number;
  removed: number;
}

/** Lines of one task's process, in order. `ended` is the last thing said about a task. */
export interface TaskNews {
  task: string;
  lines: AgentLine[];
  ended?: string;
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
  /** Show a project's folder in the system's file manager. */
  reveal(project: string): Promise<void>;
  /** Tell the user about a task, unless this window is in front. */
  notify(task: string, title: string, body: string): void;
  /** The user clicked what was told about a task. */
  onCalled(listener: (task: string) => void): () => void;
  onNews(listener: (news: TaskNews[]) => void): () => void;
}
