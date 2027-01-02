// Runs pages of the board where nobody sees it, to learn what they show and what goes wrong in them (page-seen.ts). A window of its
// own, with the same rules as a page that the user runs: nothing is loaded, nothing is kept.
import { BrowserWindow, type Session, session } from "electron";
import { errorOf, type Seen } from "./page-seen.ts";
import { closeOff, isAt, keepPlace, letGo, runPage } from "./run-page.ts";

/** One that was not there by now runs on and on. */
const PATIENCE_MS = 4000;
/** Numbers that count up, and what comes a moment later: its text is taken once it has stayed the same for so long, or in the end. */
const LOOKS_MS = 150;
const STAYS = 3;
const MOST_LOOKS = 14;
/** So many at a time: each has a process of its own. */
const AT_ONCE = 2;
const MOST_TEXT = 20_000;
/** Nothing as long as it still loads. */
const READS = `document.readyState === "complete" ? (document.body?.innerText ?? "").slice(0, ${MOST_TEXT}) : null`;

let apart: Promise<Session> | undefined;
const away = (): Promise<Session> => {
  apart ??= (async () => {
    const own = session.fromPartition("look");
    await closeOff(own);
    return own;
  })();
  return apart;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface Runs {
  id: string;
  html: string;
  w: number;
  h: number;
}

async function seeOne({ id, html, w, h }: Runs): Promise<Seen> {
  const from = new BrowserWindow({
    show: false,
    webPreferences: { session: await away(), sandbox: true, contextIsolation: true, backgroundThrottling: false },
  });
  const { webContents: around } = from;
  const errors: string[] = [];
  const address = runPage(html, true);
  let over = false;
  around.setAudioMuted(true);
  around.setWindowOpenHandler(() => ({ action: "deny" }));
  keepPlace(around, () => false);
  around.on("console-message", ({ level, message, lineNumber }) => {
    if (level === "error") errors.push(errorOf(message, lineNumber, html));
  });
  const look = async () => {
    // In a frame, as the user's: there it can neither close its window nor leave its place.
    const frame = `<iframe sandbox="allow-scripts allow-forms" width="${w}" height="${h}" src="${address}">`;
    void around.loadURL(`data:text/html,${encodeURIComponent(frame)}`).catch(() => {});
    let text: string | null = null;
    for (let looks = 0, same = 0; !over && looks < MOST_LOOKS && same < STAYS; ) {
      await wait(LOOKS_MS);
      if (over) break;
      const page = around.mainFrame.frames[0];
      if (!page || !isAt(page.url)) continue;
      const now: unknown = await page.executeJavaScript(READS).catch(() => null);
      if (typeof now !== "string") continue;
      looks++;
      same = now === text ? same + 1 : 0;
      text = now;
    }
    return text;
  };
  try {
    const text = await Promise.race([look(), wait(PATIENCE_MS).then(() => null)]);
    return { id, errors: [...errors], text: text ?? "", stuck: text === null };
  } finally {
    over = true;
    letGo(address);
    if (!from.isDestroyed()) from.destroy();
  }
}

/** Run each of them, and say what it showed, in the same order. */
export async function seePages(pages: readonly Runs[]): Promise<Seen[]> {
  const seen: Seen[] = [];
  const next = pages.entries();
  const work = async () => {
    for (const [i, page] of next) seen[i] = await seeOne(page);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return seen;
}
