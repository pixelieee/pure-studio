// The boxes with which a page asks something: alert, confirm and prompt. Electron shows each on the user's screen and the
// page stands still until it is answered. While an agent is at work in a page, or the page is out of sight, that would
// come out of nowhere, so the one who works there answers.
import type { WebContents } from "electron";

export interface Box {
  kind: "alert" | "confirm" | "prompt";
  message: string;
}
/** Null: it is shown to the user. */
export type Answer = { ok: boolean } | null;

type Shown = (info: { dialogType: string; messageText: string }, done: (ok: boolean, text: string) => void) => void;

/** The event at which Electron shows the box. It is not a public one, and nothing public is there in its place: the test tells when it goes. */
const EVENT = "-run-dialog";

/** Ask `answer` first about each box of a page. */
export function onDialog(contents: WebContents, answer: (box: Box) => Answer): void {
  // Its events are typed by name, and this one has none.
  const events = contents as unknown as NodeJS.EventEmitter;
  const shows = events.listeners(EVENT) as Shown[];
  if (!shows.length) return;
  events.removeAllListeners(EVENT);
  events.on(EVENT, ((info, done) => {
    const kind = info.dialogType === "confirm" || info.dialogType === "prompt" ? info.dialogType : "alert";
    const own = answer({ kind, message: info.messageText });
    if (own) done(own.ok, "");
    else for (const show of shows) show.call(contents, info, done);
  }) satisfies Shown);
}
