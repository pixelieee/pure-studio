// Hands a file that the window has made to the system, which asks where it goes.
import { fileName } from "../../shared/file-names.ts";
import { sayWorks } from "../parts/copied.tsx";
import { set } from "../state/state.ts";
import { notDrawn } from "../words.ts";

const TYPES = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  html: "text/html;charset=utf-8",
};

/** `name`: with its ending. */
export function give(name: string, address: string): void {
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
}

/** `name`: without its ending. */
export function giveFile(name: string, kind: keyof typeof TYPES, data: BlobPart): void {
  const address = URL.createObjectURL(new Blob([data], { type: TYPES[kind] }));
  give(`${fileName(name)}.${kind}`, address);
  // It is read once the user has said where it goes.
  const off = window.studio.onSaved(() => {
    off();
    URL.revokeObjectURL(address);
  });
}

/** Thrown with the name of what can't be drawn. */
export class NotDrawn extends Error {}

/** What makes the files may take a moment: the window says so meanwhile, and what it was when something can't be drawn. */
export async function work(lang: "zh" | "en", does: () => Promise<void>): Promise<void> {
  const over = sayWorks();
  try {
    await does();
  } catch (e) {
    set({ trouble: notDrawn(e instanceof NotDrawn ? e.message : "", lang) });
  } finally {
    over();
  }
}
