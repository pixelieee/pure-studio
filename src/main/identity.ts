// Who the app is on this computer. Run from a checkout it is another app than the installed one: the two share no data,
// run beside each other and stand apart in the taskbar.
import path from "node:path";

export interface Identity {
  /** The folder of its settings and sign-ins. */
  data: string;
  /** Windows groups windows and finds their icon in the taskbar by this name, which the installer gives its shortcut too. */
  id: string;
}

/** `appData`: the folder of the system where every app has one. */
export const identity = (installed: boolean, appData: string, env: Record<string, string | undefined>): Identity => ({
  data: env.PURE_STUDIO_DATA || path.join(appData, installed ? "Pure Studio" : "Pure Studio Dev"),
  id: installed ? "dev.pure-agent.studio" : "dev.pure-agent.studio.dev",
});
