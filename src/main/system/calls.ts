// What the window may ask of the system around it: terminals, staying awake, and telling the user while they look elsewhere.
import { Notification, powerSaveBlocker } from "electron";
import type { Settings } from "../../shared/bridge.ts";
import type { Calls } from "../calls.ts";
import { count, text } from "./input-checks.ts";
import type { Shells } from "./shells.ts";

export interface System {
  shells: Shells;
  project: (v: unknown) => string;
  settings: () => Settings;
  /** Whether the user should not be told now: they look at the window, or a test runs. */
  quiet: () => boolean;
  /** The system's own paste into the window, as its menu does it. */
  paste: () => void;
  /** Hears whether tasks run. */
  busy: (now: boolean) => void;
  /** The user has clicked what they were told about this task. */
  called: (task: string) => void;
}

/** Gives the way to let the computer sleep again. */
export function answerForSystem({ handle, hear }: Calls, { shells, project, settings, quiet, paste, busy, called }: System): () => void {
  handle("openShell", (shell, dir, cols, rows) => shells.open(text(shell), project(dir), count(cols), count(rows)));
  hear("shell", (what, shell, ...args) => {
    const id = text(shell);
    if (what === "write") shells.write(id, text(args[0]));
    else if (what === "size") shells.size(id, count(args[0]), count(args[1]));
    else if (what === "drawn") shells.drawn(id, count(args[0]));
    else if (what === "close") shells.close(id);
  });

  hear("paste", paste);

  /** Set while the computer is kept awake. */
  let blocker: number | null = null;
  const keepAwake = (on: boolean): void => {
    if (on === (blocker !== null)) return;
    if (blocker !== null) powerSaveBlocker.stop(blocker);
    // The screen may go dark; only the work goes on.
    blocker = on ? powerSaveBlocker.start("prevent-app-suspension") : null;
  };
  hear("working", (on, awake) => {
    busy(on === true);
    keepAwake(on === true && awake === true);
  });

  /** What was told about each task and is still there: the next one takes its place. */
  const told = new Map<string, Notification>();
  hear("notify", (task, about, title, body) => {
    if (quiet() || !settings().notify[about === "waiting" ? "waiting" : "over"]) return;
    const id = text(task);
    told.get(id)?.close();
    const n = new Notification({ title: text(title).slice(0, 100), body: text(body).slice(0, 200), silent: true });
    told.set(id, n);
    n.on("close", () => told.get(id) === n && told.delete(id));
    n.on("click", () => called(id));
    n.show();
  });
  return () => keepAwake(false);
}
