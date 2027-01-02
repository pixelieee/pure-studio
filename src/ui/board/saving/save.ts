// Saves pages of the board: one as a file, all of them as one file or as a folder of files. The system asks where to.
import { fileName, fileNames } from "../../../shared/file-names.ts";
import { sayWorks } from "../../parts/copied.tsx";
import { set } from "../../state/state.ts";
import { notDrawn } from "../../words.ts";
import { withData } from "../data/data.ts";
import type { Page } from "../pick.ts";
import { pageImage, sheetOf } from "../picture.ts";
import { linked } from "./linked.ts";

type Lang = "zh" | "en";
const nameOf = (page: Page): string => page.text || page.id;

/** Asks where to put it, as the system does. */
function give(name: string, address: string): void {
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
}

/** What makes the files may take a moment: the window says so meanwhile, and which page it was when one can't be drawn. */
async function work(lang: Lang, does: () => Promise<void>): Promise<void> {
  const over = sayWorks();
  try {
    await does();
  } catch (e) {
    set({ trouble: notDrawn(e instanceof NotDrawn ? e.message : "", lang) });
  } finally {
    over();
  }
}
class NotDrawn extends Error {}
const drawn = <T>(page: Page, made: Promise<T>): Promise<T> =>
  made.catch(() => {
    throw new NotDrawn(nameOf(page));
  });

export const savePicture = (page: Page, scale: number, lang: Lang): Promise<void> =>
  work(lang, async () => give(`${fileName(nameOf(page))}@${scale}x.png`, await drawn(page, pageImage(page, scale))));

/** With its data in it, as it is now. */
export async function saveHtml(page: Page): Promise<void> {
  give(`${fileName(nameOf(page))}.html`, `data:text/html;charset=utf-8,${encodeURIComponent(await withData(page.html))}`);
}

const TYPES = { pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };

function giveFile(name: string, kind: keyof typeof TYPES, data: BlobPart): void {
  const address = URL.createObjectURL(new Blob([data], { type: TYPES[kind] }));
  give(`${fileName(name)}.${kind}`, address);
  // It is read once the user has said where it goes.
  const off = window.studio.onSaved(() => {
    off();
    URL.revokeObjectURL(address);
  });
}

/** One sheet for each page, in their order. */
export const savePdf = (pages: readonly Page[], name: string, lang: Lang): Promise<void> =>
  work(lang, async () => {
    const sheets = [];
    for (const p of pages) sheets.push({ svg: await drawn(p, sheetOf(p)), w: p.w, h: p.h });
    giveFile(name, "pdf", (await window.studio.printPages(sheets)).slice());
  });

/** One slide for each page, with its text to go on with and what the speaker says. */
export const savePowerPoint = (pages: readonly Page[], name: string, lang: Lang): Promise<void> =>
  work(lang, async () => {
    const { powerPointOf } = await import("./powerpoint/powerpoint.ts");
    giveFile(name, "pptx", await powerPointOf(pages, name, drawn));
  });

const bytesOf = (address: string): Uint8Array => Uint8Array.from(atob(address.slice(address.indexOf(",") + 1)), (c) => c.charCodeAt(0));

export const savePictures = (pages: readonly Page[], name: string, lang: Lang): Promise<void> =>
  work(lang, async () => {
    const names = fileNames(pages.map(nameOf));
    const files = [];
    for (const [i, p] of pages.entries()) files.push({ name: `${names[i]}.png`, data: bytesOf(await drawn(p, pageImage(p, 2))) });
    await window.studio.saveFolder(fileName(name), files);
  });

/** They lead to one another as they do on the board. */
export async function saveSite(pages: readonly Page[], name: string): Promise<void> {
  const names = fileNames(pages.map(nameOf));
  const fileOf = Object.fromEntries(pages.map((p, i) => [p.id, `${names[i]}.html`]));
  const files = pages.map(async (p) => ({ name: fileOf[p.id]!, data: linked({ ...p, html: await withData(p.html) }, fileOf) }));
  await window.studio.saveFolder(fileName(name), await Promise.all(files));
}
