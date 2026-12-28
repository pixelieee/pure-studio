// The web pages in the pane: opening one, what the main process tells of them, and taking a picture of one along.
import { hostOf } from "../../shared/address.ts";
import type { PageNews } from "../../shared/bridge.ts";
import { pressInPage } from "../keys.ts";
import { drop, put, putAside, putBehind, type Tab, tabOf } from "../pane/tabs.ts";
import { picturesOf } from "../talk/pictures.ts";
import { langOf, translator, type Word } from "../words.ts";
import { addPictures, quote } from "./messages.ts";
import { change, reason, set, state, type Task, taskOf, withPanes } from "./state.ts";
import { inView, paneOf, putTab, setPane, tabInFront, toggleWide } from "./view.ts";

let pages = 0;

/** A tab for an address, or one that waits for it. What it shows is asked for when it comes into view. */
export const webTab = (url = "", id = `web ${++pages}`): Extract<Tab, { kind: "web" }> => ({
  kind: "web",
  id,
  now: { url, title: "", loading: false, back: false, forward: false },
});

/** Open an address in the pane, in the tab that shows it already or in a new one. */
export function openWeb(url: string): void {
  const task = inView();
  // In the settings there is no pane.
  if (!task) {
    void window.studio.openOutside(url).catch(() => {});
    return;
  }
  const there = paneOf(task).row.find((t) => t.kind === "web" && t.now.url === url);
  putTab(task, there ?? webTab(url));
  // The server may be there by now.
  if (there?.kind === "web" && there.now.failed) window.studio.actPage(there.id, "reload");
}

/** Pages that the main process has heard of. */
const begun = new Set<string>();

/** Whether a page waits for its first address. */
export const isNew = (id: string): boolean => !begun.has(id);

/** What was said last about a page, beside the message box. */
let said = "";
function say(trouble: string): void {
  said = trouble;
  set({ trouble });
}

/** It was about the page that was in front then. */
export function unsay(): void {
  if (said && state.trouble === said) set({ trouble: "" });
  said = "";
}

/** Go to an address in a page. `take`: the page gets the keyboard. */
export function visit(id: string, url: string, take: boolean): void {
  begun.add(id);
  unsay();
  void window.studio.goPage(id, url, take, ownerOf(id)?.id ?? "").catch((e) => set({ trouble: reason(e) }));
}

/** Begin with the address that a tab was opened for, when it is seen the first time. */
export const begin = (id: string, url: string): void => void (begun.has(id) || visit(id, url, false));

const ownerOf = (id: string): Task | undefined => withPanes(state).find((t) => t.pane && tabOf(t.pane, id));

/** What the main process tells of the pages. */
export function onPage(news: PageNews): void {
  if (news.kind === "now") {
    const { page, now } = news;
    const task = ownerOf(page);
    if (task) setPane(task.id, (p) => ({ ...p, row: p.row.map((t) => (t.kind === "web" && t.id === page ? { ...t, now } : t)) }));
  } else if (news.kind === "open") opened(news);
  else if (news.kind === "closed") closed(news);
  else if (news.kind === "download") say(`${translator(langOf(state.boot))("这里不能下载，请在浏览器中打开")} · ${hostOf(news.address)}`);
  else pressInPage(news.key, state);
}

/** Take away the tab of a page that closed itself. The one that opened it comes to the front in its place. */
function closed({ page, opener }: PageNews & { kind: "closed" }): void {
  const task = ownerOf(page);
  if (!task) return;
  setPane(task.id, (p) => {
    const rest = drop(p, (id) => id === page);
    const back = opener && p.used[0] === page && tabOf(rest, opener);
    return back ? { ...put(rest, back), open: p.open } : rest;
  });
  // As if there had been none: it opens with what the task has to show then.
  change(task.id, ({ pane, ...t }) => (pane && (pane.open || pane.row.length) ? { ...t, pane } : t));
}

/** A link was clicked that wants a tab. One of a page gets it beside that page, and in front only where that one is. */
function opened({ address, from, behind, page, task: by }: PageNews & { kind: "open" }): void {
  if (by && page) {
    led(by, address, page);
    return;
  }
  const task = from && ownerOf(from);
  if (!task) {
    if (page) window.studio.actPage(page, "close");
    else openWeb(address);
    return;
  }
  if (page) begun.add(page);
  setPane(task.id, (p) => {
    const tab = webTab(address, page);
    if (behind && page) return putAside(p, tab);
    const more = putBehind(p, tab, from);
    return behind || p.used[0] !== from ? more : put(more, tab);
  });
}

/** The agent of a task has opened a page for itself: a tab more, and nothing else that the user sees or has the keyboard in changes. */
function led(id: string, address: string, page: string): void {
  if (!taskOf(id)) {
    window.studio.actPage(page, "close");
    return;
  }
  begun.add(page);
  setPane(id, (p) => putAside(p, webTab(address, page)));
}

/** Put a picture of what can be seen of a page into the next message. */
export async function sendPicture(id: string): Promise<void> {
  unsay();
  const png = await window.studio.picturePage(id).catch(() => null);
  if (!png) return say(translator(langOf(state.boot))("无法截取这个页面"));
  await addPictures([new File([png as BlobPart], "page.png", { type: "image/png" })]);
  // It is to be seen there.
  if (inView()?.pane?.wide) toggleWide();
  document.getElementById("message")?.focus();
}

/** Have the user point at something in a page, for the next message; or not any more, while they do. */
export async function pick(id: string): Promise<void> {
  if (state.picking === id) return window.studio.actPage(id, "unpick");
  unsay();
  const { open } = state;
  set({ picking: id });
  // Escape is heard in the page, and the pointer goes there next.
  window.studio.actPage(id, "focus");
  let why: Word = "无法选取这个元素";
  const picked = await window.studio.pickOnPage(id).catch((e) => {
    if (reason(e).includes("The agent needs the page.")) why = "agent 要用这个网页，选取已结束";
    return undefined;
  });
  if (state.picking === id) set({ picking: null });
  if (picked === undefined) return say(translator(langOf(state.boot))(why));
  if (!picked || (open && !taskOf(open))) return;
  const [picture] = picked.picture ? await picturesOf([new File([picked.picture as BlobPart], "element.png", { type: "image/png" })]) : [];
  const { text, at = { x: 0, y: 0, width: 0, height: 0 } } = picked;
  set({ pointed: { page: id, task: open, text, at, ...(picture && { picture }) } });
}

/** Take what they pointed at into the message, with what they say about it; null: leave it. */
export function remarked(words: string | null): void {
  const { pointed } = state;
  if (!pointed) return;
  set({ pointed: null });
  const { page, at: _, task, ...one } = pointed;
  if (words === null) {
    window.studio.actPage(page, "focus");
    return;
  }
  if (task && !taskOf(task)) return;
  quote(task, { ...one, words });
  if (state.open !== task) return;
  if (inView()?.pane?.wide) toggleWide();
  document.getElementById("message")?.focus();
}

/** The same for the page in front. */
export function pickInFront(): void {
  const tab = tabInFront(state);
  if (tab?.kind === "web" && tab.now.url && !tab.now.failed) void pick(tab.id);
}

/** Give the keyboard to the address of the page in front. */
export function writeAddress(): void {
  if (tabInFront(state)?.kind === "web") document.querySelector<HTMLInputElement>(".sheet:not([hidden]) .address")?.focus();
}

/** Load the page in front again. */
export function reloadPage(): void {
  const tab = tabInFront(state);
  if (tab?.kind === "web") window.studio.actPage(tab.id, "reload");
}
