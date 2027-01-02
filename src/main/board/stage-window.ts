// The window in which an audience sees the slides, while the app's own shows the speaker their notes (ui/board/present/presenter.tsx).
// It is a part of the app's own page: that opens it blank, draws in it and closes it.
import { type BrowserWindow, type BrowserWindowConstructorOptions, screen } from "electron";
import { STAGE } from "../../shared/board.ts";
import { keepPlace } from "./run-page.ts";
import { placeOfStage } from "./stage-place.ts";

/** What the window of the app may open: this, and nothing else. Undefined for any other. */
export function stageFor(
  window: BrowserWindow,
  { url, frameName }: { url: string; frameName: string },
  aside: boolean,
): BrowserWindowConstructorOptions | undefined {
  if (url !== "about:blank" || frameName !== STAGE) return undefined;
  const { whole, ...place } = placeOfStage(screen.getAllDisplays(), screen.getDisplayMatching(window.getBounds()));
  const looks = {
    backgroundColor: "#000",
    autoHideMenuBar: true,
    titleBarStyle: "default",
    titleBarOverlay: false,
    minWidth: 320,
    minHeight: 180,
  } as const;
  // In a test it is out of sight, as the window is.
  if (aside) return { ...looks, x: -4000, y: 0, width: 960, height: 540, show: false };
  return { ...looks, ...place, ...(whole && { frame: false, fullscreen: true }) };
}

/** It can't go anywhere or open anything, and the keyboard stays with the speaker. */
export function tendStage(window: BrowserWindow, aside: boolean): void {
  window.webContents.on("did-create-window", (stage) => {
    keepPlace(stage.webContents, () => false);
    stage.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    const gone = () => !stage.isDestroyed() && stage.destroy();
    window.once("closed", gone);
    stage.once("closed", () => window.off("closed", gone));
    if (aside) stage.showInactive();
    else window.focus();
  });
}
