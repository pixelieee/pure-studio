// Runs pages of the board where nobody sees it, to learn what they show and what goes wrong in them (page-seen.ts). A window of its
// own, with the same rules as a page that the user runs: nothing is loaded, nothing is kept.
import { BrowserWindow, type Session, session } from "electron";
import { errorOf, openQuoteIn, type Seen } from "./page-seen.ts";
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
/** Its text, and the tags whose quote is not closed: what follows there is read as names of attributes, with a quote in them.
 *  Nothing as long as it still loads. */
const READS = `document.readyState === "complete" ? {
  text: (document.body?.innerText ?? "").slice(0, ${MOST_TEXT}),
  open: [...document.querySelectorAll("*")].flatMap((e) => {
    const all = [...e.attributes];
    const at = all.findIndex((a) => /["'<]/.test(a.name));
    const from = all[Math.max(at - 1, 0)];
    return at < 0 ? [] : ["<" + e.localName + " " + (at ? from.name + '="' + from.value : from.name).slice(0, 100)];
  }).slice(0, 5),
} : null`;

/** What came back of it. The page runs in the same world and may have changed what it is made of. */
const looked = (v: unknown): { text: string; open: string[] } | null =>
  typeof v === "object" && v !== null && "text" in v && typeof v.text === "string" && "open" in v && Array.isArray(v.open)
    ? { text: v.text.slice(0, MOST_TEXT), open: v.open.map((o) => String(o).slice(0, 200)).slice(0, 5) }
    : null;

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
  let open: string[] = [];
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
      const is = looked(await page.executeJavaScript(READS).catch(() => null));
      if (!is) continue;
      const now = is.text;
      open = is.open;
      looks++;
      same = now === text ? same + 1 : 0;
      text = now;
    }
    return text;
  };
  try {
    const text = await Promise.race([look(), wait(PATIENCE_MS).then(() => null)]);
    return { id, errors: [...open.map(openQuoteIn), ...errors], text: text ?? "", stuck: text === null };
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
