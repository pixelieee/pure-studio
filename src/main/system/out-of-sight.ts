// A window that is closed while tasks run goes out of sight instead of ending, and the tasks go on. Until it is back, a sign
// beside the clock opens it or ends the app; a Mac has the Dock for that.
import { type BrowserWindow, Menu, Notification, Tray } from "electron";

interface Around {
  /** Whether a window that is closed now has to stay: tasks run, and the user wants them to go on. */
  stays: () => boolean;
  chinese: () => boolean;
  picture: string;
  /** Brings the window back. */
  open: () => void;
  quit: () => void;
  /** Tests show no sign and tell nothing: both would be seen on the computer they run on. */
  silent: boolean;
}

export class OutOfSight {
  #sign: Tray | null = null;
  /** The app is ending: windows close for good. */
  ending = false;
  /** Once for each start of the app. */
  #told = false;
  readonly #around: Around;

  constructor(around: Around) {
    this.#around = around;
  }

  /** From here on closing this window goes by `stays`. */
  tend(window: BrowserWindow): void {
    window.on("close", (e) => {
      if (this.ending || !this.#around.stays()) return;
      e.preventDefault();
      window.hide();
      this.#say();
    });
    window.on("show", () => this.#clear());
    window.on("closed", () => this.#clear());
  }

  #say(): void {
    const { silent, chinese, picture, open, quit } = this.#around;
    if (silent) return;
    const zh = chinese();
    if (process.platform !== "darwin" && !this.#sign) {
      this.#sign = new Tray(picture);
      this.#sign.setToolTip("Pure Studio");
      this.#sign.on("click", open);
      this.#sign.setContextMenu(
        Menu.buildFromTemplate([
          { label: zh ? "打开 Pure Studio" : "Open Pure Studio", click: open },
          { label: zh ? "退出" : "Quit", click: quit },
        ]),
      );
    }
    if (this.#told) return;
    this.#told = true;
    const n = new Notification({
      title: zh ? "任务继续运行" : "Your tasks go on",
      body: zh ? "Pure Studio 已收到系统托盘，可在那里打开或退出。" : "Pure Studio is beside the clock. Open or quit it there.",
      silent: true,
    });
    n.on("click", open);
    n.show();
  }

  #clear(): void {
    this.#sign?.destroy();
    this.#sign = null;
  }
}
