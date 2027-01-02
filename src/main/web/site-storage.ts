// Where the web tabs keep their cookies and all else of the sites, and what no site is allowed.
import { type Session, session, type WebContents, type WebPreferences } from "electron";

/** What a page may do with this computer: nothing. Each is said, so that a page cannot ask for more for one it opens. */
export const FENCED: WebPreferences = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webviewTag: false,
  spellcheck: false,
  // Or each page that opens would take the keyboard, out of sight too. Who is to have it is said (`take`).
  focusOnNavigation: false,
  // A page that asks again and again can be made to stop.
  safeDialogs: true,
};

/** The store of the pages: apart from the window's own, and from one start of the app to the next. `refused`: a page wanted to download this. */
export function webStore(refused: (address: string, by: WebContents) => void): Session {
  const kept = session.fromPartition("persist:web");
  // Sites that know Electron by its name take it for an app of their own or a robot; ours is nobody's business.
  kept.setUserAgent(kept.getUserAgent().replace(/ (?!AppleWebKit|Chrome|Safari)[\w.-]+\/\S+/g, ""));
  // Camera, place, notifications, the clipboard, other programs: nobody is asked, so the answer is no.
  kept.setPermissionRequestHandler((_page, _permission, answer) => answer(false));
  kept.setPermissionCheckHandler(() => false);
  kept.setDevicePermissionHandler(() => false);
  kept.on("will-download", (e, item, contents) => {
    e.preventDefault();
    refused(item.getURL(), contents);
  });
  return kept;
}
