// How the window's calls come in (shared/bridge.ts): only those of our own page are answered. What each call does stands
// with the part of the app that it is for (agent/calls.ts and the others); every answer checks what it is given.
import { type BrowserWindow, ipcMain } from "electron";

export interface Calls {
  /** Answers a call that waits for its answer. */
  handle(name: string, answer: (...args: unknown[]) => unknown): void;
  /** Takes in a call that waits for none. */
  hear(name: string, take: (...args: unknown[]) => void): void;
}

/** `window`: the one whose page may call, as it is at that moment. */
export function callsOf(window: () => BrowserWindow | null): Calls {
  const ours = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean => e.senderFrame === window()?.webContents.mainFrame;
  return {
    handle: (name, answer) =>
      ipcMain.handle(name, (e, ...args) => {
        if (!ours(e)) throw new Error("not allowed");
        return answer(...args);
      }),
    hear: (name, take) =>
      void ipcMain.on(name, (e, ...args) => {
        if (ours(e)) take(...args);
      }),
  };
}
