// The main process: one window without Node, and the calls it may make (shared/bridge.ts).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  Notification,
  nativeTheme,
  powerSaveBlocker,
  screen,
  session,
  shell,
  type WebContents,
} from "electron";
import { isLocal, isWeb } from "../shared/address.ts";
import { BOARD_SERVER } from "../shared/board-tools.ts";
import type { Boot, PageAct, PagePlace, TaskNews } from "../shared/bridge.ts";
import { OWN_SERVER, type PageTool } from "../shared/browser.ts";
import { COMPUTER_SERVER } from "../shared/computer.ts";
import type { UsageReport } from "../shared/usage.ts";
import { CommandOutputs } from "./agent/command-output.ts";
import { agentLaunch } from "./agent/launch.ts";
import { Asks } from "./agent/own-asks.ts";
import { Skills } from "./agent/skills.ts";
import { isOver, Tasks } from "./agent/tasks.ts";
import { Boards } from "./board/board-store.ts";
import { BOARD_TOOL_LIST, boardOf, whoseBoard } from "./board/board-tools.ts";
import { announce, closeOff, keepPlace, runPage } from "./board/run-page.ts";
import { Access, type Own } from "./browser/access.ts";
import { Asked } from "./browser/asked.ts";
import { Lending } from "./browser/lending.ts";
import { Once } from "./browser/once.ts";
import { ToolServer } from "./browser/server.ts";
import { TOOLS } from "./browser/tool-list.ts";
import { browserOf } from "./browser/tools.ts";
import { Computer } from "./computer/computer.ts";
import { loadLibrary } from "./computer/library.ts";
import { toolsOf } from "./computer/tools.ts";
import { Kept } from "./guests/kept.ts";
import { identity } from "./identity.ts";
import { here } from "./makers/find.ts";
import { Makers } from "./makers/makers.ts";
import { MAKERS } from "./makers/records.ts";
import { branchesOf, pageOf, switchBranch } from "./project/branches.ts";
import { readChanges, Snapshots } from "./project/changes.ts";
import { aboutCommit, commit } from "./project/commit.ts";
import { listFolder, nameOf, placeIn, readFile } from "./project/files.ts";
import { Finder } from "./project/find-files.ts";
import { forgetOld } from "./project/old-snapshots.ts";
import { Undo } from "./project/undo.ts";
import { Copies } from "./project/worker-copies.ts";
import { addTextMenu } from "./system/context-menu.ts";
import { sealer } from "./system/encryption.ts";
import { count, message, shown, snapshot, text } from "./system/input-checks.ts";
import { checkSettings, readSettings, writeSettings } from "./system/settings.ts";
import { Shells, shellsOf } from "./system/shells.ts";
import { LEAST, placeOn, readPlace, writePlace } from "./system/window-place.ts";
import { cookiesIn } from "./web/cookie-file.ts";
import { cookiesOf } from "./web/firefox-cookies.ts";
import { SignIns } from "./web/import-sign-ins.ts";
import { localServers } from "./web/local-servers.ts";
import { closed, sources } from "./web/other-browsers.ts";
import { Pages } from "./web/pages.ts";
import { Logins, typedLogin } from "./web/saved-logins.ts";
import { Visits } from "./web/visits.ts";

const PAGE = path.join(import.meta.dirname, "index.html");
const BAR = 44;
/** Longer than any message; a command has room for this much. */
const MAX_MESSAGE = 10_000;

const me = identity(app.isPackaged, app.getPath("appData"), process.env);
app.setPath("userData", me.data);
/** One app for a data folder. A second one brings the first to the front, and touches nothing. */
const first = app.requestSingleInstanceLock();
if (!first) app.quit();
app.setAppUserModelId(me.id);

const file = path.join(app.getPath("userData"), "settings.json");
let settings = readSettings(file);
let window: BrowserWindow | null = null;
const placeFile = path.join(app.getPath("userData"), "window.json");
const launch = agentLaunch(process.resourcesPath, process.env);
// What an undo took away serves this run only: what earlier runs left goes. Snapshots stay for the next ones.
const kept = path.join(app.getPath("userData"), "snapshots");
const marks = path.join(app.getPath("userData"), "marks");
const snapshots = new Snapshots(marks);
const undo = new Undo(path.join(kept, String(process.pid)), snapshots);
const shells = new Shells(
  (news) => window?.webContents.send("shellNews", news),
  () => settings.shell,
);
const visits = new Visits(path.join(app.getPath("userData"), "visits.json"));
const logins = new Logins(path.join(app.getPath("userData"), "logins"), sealer);
/** A page as the window may hear of it: a site can write a password into its title and address. */
const asTold = <T extends { title: string; url: string }>(page: T): T => ({
  ...page,
  title: logins.hides.from(page.title),
  url: logins.hides.from(page.url),
});
const pages = new Pages({
  window: () => window,
  tell: (news) => window?.webContents.send("pageNews", news.kind === "now" ? { ...news, now: asTold(news.now) } : news),
  dress: withMenu,
  visits,
  hides: () => logins.hides,
  // Tests do not wait for minutes.
  unseen: Number(process.env.PURE_STUDIO_UNSEEN),
});
const asked = new Asked();
const asks = new Asks((news) => {
  window?.webContents.send("ownAsks", news.kind === "ask" && news.ask.kind === "tab" ? { ...news, ask: asTold(news.ask) } : news);
  return !!window;
});
const once = new Once();
const lending = new Lending(pages, asks, once);
/** Every text for a model goes through this, from whichever server of the app: the one last place. */
const hiding = async (text: string): Promise<string> => {
  await logins.load();
  return logins.hides.from(text);
};
const server = new ToolServer(TOOLS, hiding);
const boards = new Boards(path.join(app.getPath("userData"), "boards"));
const whose = whoseBoard(async (task) => tasks?.ask(task, { type: "state" }));
const boardServer = new ToolServer(BOARD_TOOL_LIST, hiding);
// Whoever is started again gets another secret: what earlier runs left is of no use, and goes.
const entries = path.join(app.getPath("userData"), "entries");
const own: Own[] = [
  {
    name: OWN_SERVER,
    server,
    begin: (task) => browserOf(task, { pages, asked, lending, asks, logins }, () => settings.browse),
    // What only looks at a page runs unasked, also while a plan is made. To open one is a part of that too.
    autoApprove: "readOnly",
    askInPlan: ["browser_open"] satisfies PageTool[],
    on: () => settings.browse,
  },
  {
    name: BOARD_SERVER,
    server: boardServer,
    begin: (task) =>
      boardOf(
        boards,
        () => whose(task),
        (change) => window?.webContents.send("boardNews", { task, change }),
      ),
    autoApprove: "all",
  },
];
const access = new Access(path.join(entries, String(process.pid)), own);
/** Absent without the library for it. */
let computer: Computer | undefined;
const outputs = new CommandOutputs();
const copies = new Copies();
const tell = (news: TaskNews[]): void => {
  for (const { task, lines } of news) {
    outputs.hear(task, lines);
    copies.hear(lines);
  }
  window?.webContents.send("news", news);
  for (const { task, lines, ended } of news) {
    for (const line of lines) {
      asked.hear(task, line);
      once.hear(task, line);
    }
    if (ended === undefined && !lines.some(isOver)) continue;
    asks.drop(task);
    asked.over(task, ended !== undefined);
    once.over(task);
    pages.over(task);
    computer?.over(task, ended !== undefined);
  }
};
const guests = new Kept(path.join(app.getPath("userData"), "guests.json"));
// Tests give records of their own: what is installed on the computer is not started by them.
const makers = new Makers(process.env.PURE_STUDIO_MAKERS ? JSON.parse(process.env.PURE_STUDIO_MAKERS) : MAKERS, {
  machine: here(),
  folder: app.getPath("userData"),
  version: app.getVersion(),
  kept: guests,
  aside: !!process.env.PURE_STUDIO_ASIDE,
});
const tasks =
  "problem" in launch ? null : new Tasks(launch, tell, access.give, (guest, cwd, onLine, onEnd) => makers.begin(guest, cwd, onLine, onEnd));
/** The programs of this computer as tools of an agent, where there is a library that can use them. */
async function lendComputer(): Promise<ToolServer | undefined> {
  const library = await loadLibrary(process.env.PURE_STUDIO_COMPUTER);
  if (!library) return;
  const lent = new ToolServer(toolsOf(library), hiding);
  computer = new Computer({
    library,
    asks,
    tell: (news) => window?.webContents.send("computerNews", news),
    plans: async (task) => (await running().ask(task, { type: "state" })).mode === "plan",
    icon: async (program) => {
      const icon = await app.getFileIcon(program, { size: "normal" }).catch(() => null);
      return icon && !icon.isEmpty() ? icon.toDataURL() : undefined;
    },
    own: process.execPath,
  });
  // The user is asked here, once about each program.
  own.push({ name: COMPUTER_SERVER, server: lent, begin: computer.begin, autoApprove: "all" });
  return lent;
}
/** Set while the computer is kept awake. */
let blocker: number | null = null;
function keepAwake(on: boolean): void {
  if (on === (blocker !== null)) return;
  if (blocker !== null) powerSaveBlocker.stop(blocker);
  // The screen may go dark; only the work goes on.
  blocker = on ? powerSaveBlocker.start("prevent-app-suspension") : null;
}

const colours = () =>
  nativeTheme.shouldUseDarkColors ? { color: "#1c1c1f", symbolColor: "#c8c8cc" } : { color: "#f7f7f8", symbolColor: "#47474c" };

/** The system draws the window's buttons over the page. Clear behind them, so a dialog's shade covers that corner too. */
const overlay = () => ({ color: "#00000000", symbolColor: colours().symbolColor, height: Math.round(BAR * settings.size) });

/** Tests run while somebody works: their windows stay off the screen, take no keyboard and open nothing. */
const aside = !!process.env.PURE_STUDIO_ASIDE;

const openOutside = async (url: string): Promise<void> => {
  if (isWeb(url) && !aside) await shell.openExternal(url);
};

/** The menu of a right click on text, pictures and links. */
function withMenu(contents: WebContents): void {
  const zh = () => (settings.lang === "system" ? app.getLocale().startsWith("zh") : settings.lang === "zh");
  addTextMenu(
    contents,
    () => (zh() ? "zh" : "en"),
    (url) => clipboard.writeText(url),
    (template) => Menu.buildFromTemplate(template).popup(),
  );
}

function open(): void {
  nativeTheme.themeSource = settings.theme;
  const old = readPlace(placeFile);
  const main = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter((d) => d.id !== main.id);
  const box = placeOn([main.workArea, ...others.map((d) => d.workArea)], old);
  const opened = new BrowserWindow({
    ...box,
    minWidth: LEAST.width,
    minHeight: LEAST.height,
    show: false,
    title: "Pure Studio",
    icon: path.join(import.meta.dirname, "icon.png"),
    backgroundColor: colours().color,
    titleBarStyle: "hidden",
    ...(process.platform === "darwin" ? {} : { titleBarOverlay: overlay() }),
    webPreferences: {
      preload: path.join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      zoomFactor: settings.size,
    },
  });
  window = opened;
  if (aside) opened.setPosition(-4000, 0);
  opened.once("ready-to-show", () => {
    if (aside) opened.showInactive();
    else if (old?.full) opened.maximize();
    else opened.show();
  });
  const keep = () => {
    // Minimised, it does not tell whether it filled the screen before.
    if (!opened.isMinimized()) writePlace(placeFile, { ...opened.getNormalBounds(), full: opened.isMaximized() });
  };
  // Soon after it moved, not only at the end: the system may go down with the window open.
  let soon: NodeJS.Timeout | undefined;
  const later = () => {
    clearTimeout(soon);
    soon = setTimeout(keep, 300);
  };
  opened.on("move", later).on("resize", later).on("close", keep);
  opened.on("closed", () => {
    clearTimeout(soon);
    window = null;
    shells.closeAll();
    pages.closeAll();
    keepAwake(false);
  });
  keepPlace(window.webContents, (key) => pages.keyTaken(key));
  // Links to this computer open beside the task, those of the web in the browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocal(url)) window?.webContents.send("pageNews", { kind: "open", address: url });
    else void openOutside(url);
    return { action: "deny" };
  });
  withMenu(window.webContents);
  void window.loadFile(PAGE);
}

const dress = () => {
  if (process.platform !== "darwin") window?.setTitleBarOverlay(overlay());
};
nativeTheme.on("updated", dress);

/** Answer calls from our own page only. Arguments are checked by each handler. */
function handle(name: string, answer: (...args: unknown[]) => unknown): void {
  ipcMain.handle(name, (e, ...args) => {
    if (e.senderFrame !== window?.webContents.mainFrame) throw new Error("not allowed");
    return answer(...args);
  });
}
/** Projects that were removed since the app began: the window may put these back. */
const removed = new Set<string>();
/** Only folders the user picked: the window can't start an agent anywhere else. */
const project = (v: unknown): string => {
  if (!settings.projects.includes(text(v))) throw new Error("not one of your projects");
  return text(v);
};
/** A project, or a worker's copy of one: for looking only. */
const seen = (v: unknown): string => (copies.has(text(v)) ? text(v) : project(v));
const running = (): Tasks => {
  if (!tasks) throw new Error("problem" in launch ? launch.problem : "");
  return tasks;
};

handle(
  "boot",
  (): Boot => ({
    settings,
    version: app.getVersion(),
    shells: shellsOf(process.platform, process.env).map(({ id, name }) => ({ id, name })),
    locale: app.getLocale(),
    platform: process.platform,
    problem: "problem" in launch ? launch.problem : null,
  }),
);
handle("save", (v) => {
  // Projects are added by pickProject, dropProject and adoptTask; from here they can only be removed, put back or reordered.
  const next = checkSettings(v);
  const { size, projects } = settings;
  settings = { ...next, projects: next.projects.filter((p) => projects.includes(p) || removed.has(p)) };
  for (const p of projects) if (!settings.projects.includes(p)) removed.add(p);
  nativeTheme.themeSource = settings.theme;
  if (settings.size !== size) {
    window?.webContents.setZoomFactor(settings.size);
    dress();
  }
  writeSettings(file, settings);
});
const adopt = (dir: string | undefined): string | null => {
  if (!dir) return null;
  settings = checkSettings({ ...settings, projects: [...new Set([dir, ...settings.projects])] });
  writeSettings(file, settings);
  return dir;
};
/** A folder that the user picks; undefined when they don't. */
async function askFolder(...more: "createDirectory"[]): Promise<string | undefined> {
  return !window || aside ? undefined : (await dialog.showOpenDialog(window, { properties: ["openDirectory", ...more] })).filePaths[0];
}
handle("pickProject", async () => adopt(await askFolder("createDirectory")));
handle("dropProject", (dir) => adopt(fs.statSync(text(dir), { throwIfNoEntry: false })?.isDirectory() ? text(dir) : undefined));
// Not a folder that the window names: one where the agent itself says that it has worked.
handle("adoptTask", async (agent, session, days, looks) => {
  const { tasks: used } = (await running().ask(text(agent), { type: "usage", days: Number(days) })) as unknown as UsageReport;
  const cwd = used.find((u) => u.id === session)?.cwd;
  const there = cwd && fs.statSync(cwd, { throwIfNoEntry: false })?.isDirectory() ? cwd : undefined;
  return looks === true ? (there ?? null) : adopt(there);
});
// Without a folder: only to set a key up, before the first project.
handle("start", (task, dir, reads, guest) => {
  const at = dir === "" ? app.getPath("userData") : project(dir);
  if (!fs.existsSync(at)) throw new Error(`no such folder: ${at}`);
  running().start(text(task), at, reads === true, guest === undefined ? "" : text(guest));
});
handle("otherAgents", () => makers.list());
handle("agentStanding", (id) => makers.standing(text(id)));
handle("signInAgent", (id) => makers.signIn(text(id)));
handle("signOutAgent", (id) => makers.signOut(text(id)));
ipcMain.on("stopSignIn", (e, id) => e.senderFrame === window?.webContents.mainFrame && makers.stopSigning(text(id)));
handle("guestTasks", (dir) => guests.in(project(dir)));
handle("ask", async (task, m) => {
  const reply = await running().ask(text(task), message(m));
  copies.listed(reply.workers);
  return reply;
});
handle("stop", (task) => running().stop(text(task)));
handle("list", (dir, folder) => listFolder(project(dir), text(folder)));
handle("read", (dir, name) => readFile(seen(dir), text(name)));
handle("reveal", async (dir, name) => {
  const place = name === undefined ? seen(dir) : await placeIn(seen(dir), text(name));
  if (aside) return;
  if (name === undefined) await shell.openPath(place);
  else shell.showItemInFolder(place);
});
/** The last file that the window saved, where the user wanted it. */
let lastSaved = "";
handle("revealSaved", () => {
  if (lastSaved && !aside) shell.showItemInFolder(lastSaved);
});
handle("revealOwn", async (name) => {
  const place = await placeIn(os.homedir(), text(name));
  if (!aside) shell.showItemInFolder(place);
});
/** What writes to a project, and what remembers how it is, one after the other. */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = turn.then(work);
  turn = mine.catch(() => {});
  return mine;
}
handle("mark", (dir) => {
  const cwd = project(dir);
  return inTurn(() => snapshots.take(cwd));
});
handle("changes", (dir, since) => {
  const mark = snapshot(since);
  return mark ? snapshots.read(project(dir), mark) : readChanges(project(dir));
});
handle("undo", (dir, files, since) => {
  const [cwd, picked, mark] = [project(dir), shown(files), snapshot(since)];
  return inTurn(() => undo.undo(cwd, picked, mark));
});
handle("takeBack", (dir, back) => {
  const [cwd, id] = [project(dir), text(back)];
  return inTurn(() => undo.takeBack(cwd, id));
});
const finder = new Finder();
handle("pathOf", (dir, place) => nameOf(dir === "" ? "" : project(dir), text(place)));
handle("pickFolder", async (dir) => {
  const root = project(dir);
  const picked = !window || aside ? null : await dialog.showOpenDialog(window, { defaultPath: root, properties: ["openDirectory"] });
  return picked?.filePaths[0] ? nameOf(root, picked.filePaths[0]) : "";
});
handle("commandOutput", (task, id) => outputs.read(text(task), text(id)));
handle("findFiles", (dir, letters) => finder.find(project(dir), text(letters)));
handle("aboutCommit", (dir, files, since) => {
  if (!Array.isArray(files)) throw new Error("expected files");
  return aboutCommit(project(dir), snapshots, files.map(text), snapshot(since));
});
handle("branches", (dir) => branchesOf(project(dir)));
handle("pageOf", (dir) => pageOf(project(dir)));
handle("switchBranch", (dir, name, make) => switchBranch(project(dir), text(name), make === true));
// Not in turn: hooks may run for minutes, and a task elsewhere is not to wait for them.
handle("commit", (dir, files, words, since) => {
  const message = text(words).trim();
  if (!message || message.length > MAX_MESSAGE) throw new Error("expected a message");
  return commit(project(dir), snapshots, shown(files), message, snapshot(since));
});
handle("openShell", (shell, dir, cols, rows) => shells.open(text(shell), project(dir), count(cols), count(rows)));
ipcMain.on("shell", (e, what, shell, ...args) => {
  if (e.senderFrame !== window?.webContents.mainFrame) return;
  const id = text(shell);
  if (what === "write") shells.write(id, text(args[0]));
  else if (what === "size") shells.size(id, count(args[0]), count(args[1]));
  else if (what === "drawn") shells.drawn(id, count(args[0]));
  else if (what === "close") shells.close(id);
});
handle("goPage", (page, address, take, task) => pages.go(text(page), text(address), take === true, text(task)));
/** From the pixels of the window's page to those of the screen: they differ by how large everything is drawn. */
const place = (v: unknown): PagePlace => {
  const at = message(v);
  const [x, y, width, height] = ["x", "y", "width", "height"].map((k) => {
    const n = at[k];
    if (typeof n !== "number" || !Number.isFinite(n)) throw new Error("expected a place");
    return Math.max(0, Math.round(n * settings.size));
  });
  return { x: x!, y: y!, width: width!, height: height! };
};
handle("placePage", (page, at) => pages.place(text(page), at === null ? null : place(at)));
handle("picturePage", async (page) => {
  await logins.load();
  return (await pages.pictureToSend(text(page)))?.toPNG() ?? null;
});
handle("pickOnPage", (page) => logins.load().then(() => pages.pick(text(page))));
// Not as a JPEG: that dulls the colours of letters, and the page would be seen to change.
handle("stillPage", async (page) => (await pages.picture(text(page)))?.toDataURL() ?? null);
handle("readBoard", async (task, known) => boards.read(await whose(task, known)));
handle("runPage", runPage);
handle("keepBoard", async (task, known, board) => boards.keep(await whose(task, known), board));
handle("lastPages", () => visits.list());
handle("localServers", localServers);
handle("clearPages", () => {
  visits.clear();
  return pages.clear();
});
const skills = new Skills(path.join(process.env.PURE_HOME || path.join(os.homedir(), ".pure"), "skills"), process.env.PURE_STUDIO_HOME);
handle("skillSources", () => skills.sources());
handle("findSkills", (source) => skills.find(source, askFolder));
handle("bringSkills", (chosen) => skills.bring(Array.isArray(chosen) ? chosen.map(Number) : []));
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
ipcMain.on("dropSignIns", (e) => e.senderFrame === window?.webContents.mainFrame && signIns.drop());
handle("savedLogins", () => logins.list());
handle("saveLogin", (login, password) => logins.save(text(message(login).site), text(message(login).name), text(password)));
handle("dropLogin", (login) => logins.drop(text(message(login).site), text(message(login).name)));
handle("openOutside", (url) => openOutside(text(url)));
ipcMain.on("actPage", (e, page, what) => {
  const acts: PageAct[] = ["back", "forward", "reload", "stop", "focus", "unpick", "close"];
  if (e.senderFrame === window?.webContents.mainFrame && acts.includes(what)) pages.act(text(page), what);
});
ipcMain.on("answerAsk", (e, id, allow, why, chosen) => {
  if (e.senderFrame !== window?.webContents.mainFrame) return;
  asks.settle(text(id), { allow: allow === true, ...(why && { reason: text(why) }), ...(chosen && { chosen: text(chosen) }) });
});
ipcMain.on("typeLogin", (e, id, typed) => {
  if (e.senderFrame === window?.webContents.mainFrame) asks.settle(text(id), { allow: true, typed: typedLogin(typed) });
});
ipcMain.on("signInAlone", (e, id) => {
  if (e.senderFrame === window?.webContents.mainFrame) asks.settle(text(id), { allow: false, alone: true });
});
ipcMain.on("lendOnce", (e, task, ask, page, url) => {
  if (e.senderFrame === window?.webContents.mainFrame) once.yes(text(task), text(ask), text(page), text(url));
});
ipcMain.on("ownPage", (e, page, task) => {
  if (e.senderFrame === window?.webContents.mainFrame) pages.own(text(page), text(task));
});
ipcMain.on("keepKeys", (e, keys) => {
  if (e.senderFrame === window?.webContents.mainFrame && Array.isArray(keys)) pages.keys = new Set(keys.map(text));
});
ipcMain.on("send", (e, task, m) => {
  if (e.senderFrame !== window?.webContents.mainFrame) return;
  const { type } = message(m);
  if (type === "interrupt") {
    // Before the agent has heard of it: from now on nothing is done in any program.
    computer?.stop(text(task));
    asks.drop(text(task));
  }
  if (type === "prompt") computer?.goOn(text(task));
  tasks?.send(text(task), message(m));
});
handle("showProgram", (task) => computer?.show(text(task)) ?? false);
handle("pictureProgram", (task, since, side) => computer?.picture(text(task), text(since), count(side)) ?? null);

ipcMain.on("keepAwake", (e, on) => {
  if (e.senderFrame === window?.webContents.mainFrame) keepAwake(on === true);
});

/** What was told about each task and is still there: the next one takes its place. */
const told = new Map<string, Notification>();
ipcMain.on("notify", (e, task, about, title, body) => {
  if (e.senderFrame !== window?.webContents.mainFrame || window?.isFocused()) return;
  if (!settings.notify[about === "waiting" ? "waiting" : "over"]) return;
  if (aside) return;
  const id = text(task);
  told.get(id)?.close();
  const n = new Notification({ title: text(title).slice(0, 100), body: text(body).slice(0, 200), silent: true });
  told.set(id, n);
  n.on("close", () => told.get(id) === n && told.delete(id));
  n.on("click", () => {
    front();
    window?.webContents.send("called", id);
  });
  n.show();
});

function front(): void {
  if (aside) window?.showInactive();
  else {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  }
}
app.on("second-instance", front);
app.on("window-all-closed", () => app.quit());
app.on("activate", () => {
  if (!window && app.isReady()) open();
});
// Let every agent save its session before the app is gone.
let saved = false;
app.on("before-quit", (e) => {
  makers.stopAll();
  if (saved || !tasks) return;
  e.preventDefault();
  // An undo that has begun is finished too.
  void Promise.all([tasks.stopAll(), turn]).finally(() => {
    server.close();
    boardServer.close();
    computer?.close();
    saved = true;
    app.quit();
  });
});

announce();
// Not a top-level await: Electron is ready only after this module has run to its end.
void app.whenReady().then(async () => {
  if (!first) return;
  // Without the menu that Electron brings along: its keys reload the page, close the window and zoom past the settings.
  // A Mac needs one to copy and to quit.
  const mac: MenuItemConstructorOptions[] = [
    { role: "appMenu" },
    { role: "editMenu" },
    { role: "windowMenu", submenu: [{ role: "minimize" }, { role: "zoom" }, { role: "togglefullscreen" }, { role: "front" }] },
  ];
  Menu.setApplicationMenu(process.platform === "darwin" ? Menu.buildFromTemplate(mac) : null);
  await closeOff(session.defaultSession);
  session.defaultSession.on("will-download", (_e, item) => {
    if (aside) item.setSavePath(path.join(app.getPath("userData"), item.getFilename()));
    item.once("done", (_, state) => {
      if (state === "cancelled") return;
      lastSaved = state === "completed" ? item.getSavePath() : "";
      window?.webContents.send("saved", lastSaved && path.basename(lastSaved));
    });
  });
  // Before the first agent starts. Without it they work all the same, but have no page to use.
  const lent = await lendComputer().catch(() => undefined);
  await Promise.allSettled([server.listen(), boardServer.listen(), lent?.listen()]);
  void logins.load();
  open();
  for (const dir of [kept, entries]) {
    const old = (await fs.promises.readdir(dir).catch(() => [])).filter((d) => d !== String(process.pid));
    await Promise.allSettled(old.map((d) => fs.promises.rm(path.join(dir, d), { recursive: true, force: true })));
  }
  await forgetOld(marks);
});
