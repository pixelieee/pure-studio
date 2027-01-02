// What the window may ask about web pages: those in its tabs, the sign-ins that are brought in, and the saved logins.
import type { PageAct, PagePlace } from "../../shared/bridge.ts";
import type { Calls } from "../calls.ts";
import { message, text } from "../system/input-checks.ts";
import { cookiesIn } from "./cookie-file.ts";
import { cookiesOf } from "./firefox-cookies.ts";
import { SignIns } from "./import-sign-ins.ts";
import { localServers } from "./local-servers.ts";
import { closed, sources } from "./other-browsers.ts";
import type { Pages } from "./pages.ts";
import type { Logins } from "./saved-logins.ts";
import type { Visits } from "./visits.ts";

const ACTS: PageAct[] = ["back", "forward", "reload", "stop", "focus", "unpick", "close"];

export interface Web {
  pages: Pages;
  visits: Visits;
  logins: Logins;
  /** How large the window draws everything. */
  size: () => number;
}

export function answerForWeb({ handle, hear }: Calls, { pages, visits, logins, size }: Web): void {
  /** From the pixels of the window's page to those of the screen: they differ by how large everything is drawn. */
  const place = (v: unknown): PagePlace => {
    const at = message(v);
    const [x, y, width, height] = ["x", "y", "width", "height"].map((k) => {
      const n = at[k];
      if (typeof n !== "number" || !Number.isFinite(n)) throw new Error("expected a place");
      return Math.max(0, Math.round(n * size()));
    });
    return { x: x!, y: y!, width: width!, height: height! };
  };
  handle("goPage", (page, address, take, task) => pages.go(text(page), text(address), take === true, text(task)));
  handle("placePage", (page, at) => pages.place(text(page), at === null ? null : place(at)));
  handle("picturePage", async (page) => {
    await logins.load();
    return (await pages.pictureToSend(text(page)))?.toPNG() ?? null;
  });
  handle("pickOnPage", (page) => logins.load().then(() => pages.pick(text(page))));
  // Not as a JPEG: that dulls the colours of letters, and the page would be seen to change.
  handle("stillPage", async (page) => (await pages.picture(text(page)))?.toDataURL() ?? null);
  handle("lastPages", () => visits.list());
  handle("localServers", localServers);
  handle("clearPages", () => {
    visits.clear();
    return pages.clear();
  });
  hear("actPage", (page, what) => {
    if (ACTS.includes(what as PageAct)) pages.act(text(page), what as PageAct);
  });
  hear("ownPage", (page, task) => pages.own(text(page), text(task)));
  hear("keepKeys", (keys) => {
    if (Array.isArray(keys)) pages.keys = new Set(keys.map(text));
  });

  // The window names a browser by its place in the list, never by a folder.
  const signIns = new SignIns();
  handle("signInSources", () => ({ open: sources().map((s) => s.name), closed: closed() }));
  handle("readSignIns", (from) => {
    const { browser, text: written } = message(from);
    if (typeof written === "string") return signIns.hold(cookiesIn(written));
    const source = sources()[Number(browser)];
    if (!source) throw new Error("expected a browser");
    return signIns.hold(cookiesOf(source.dir));
  });
  handle("bringSignIns", async (sites) => {
    if (!Array.isArray(sites)) throw new Error("expected sites");
    return pages.withNew(sites.map(text), (kept) => signIns.bring(sites.map(text), kept));
  });
  hear("dropSignIns", () => signIns.drop());

  handle("savedLogins", () => logins.list());
  handle("saveLogin", (login, password) => logins.save(text(message(login).site), text(message(login).name), text(password)));
  handle("dropLogin", (login) => logins.drop(text(message(login).site), text(message(login).name)));
}
