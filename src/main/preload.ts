// The only way from the window to the main process: named calls, no Node, no raw IPC.
import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Bridge } from "../shared/bridge.ts";

const bridge: Bridge = {
  boot: () => ipcRenderer.invoke("boot"),
  save: (settings) => ipcRenderer.invoke("save", settings),
  pickProject: () => ipcRenderer.invoke("pickProject"),
  // Only a file that the user dropped or chose has a path; the page cannot make one up.
  dropProject: (folder) => ipcRenderer.invoke("dropProject", webUtils.getPathForFile(folder)),
  adoptTask: (agent, session, days, looks) => ipcRenderer.invoke("adoptTask", agent, session, days, looks),
  start: (task, project, reads = false, guest) => ipcRenderer.invoke("start", task, project, reads, ...(guest ? [guest] : [])),
  otherAgents: () => ipcRenderer.invoke("otherAgents"),
  agentStanding: (id) => ipcRenderer.invoke("agentStanding", id),
  signInAgent: (id) => ipcRenderer.invoke("signInAgent", id),
  signOutAgent: (id) => ipcRenderer.invoke("signOutAgent", id),
  stopSignIn: (id) => ipcRenderer.send("stopSignIn", id),
  guestTasks: (project) => ipcRenderer.invoke("guestTasks", project),
  send: (task, message) => ipcRenderer.send("send", task, message),
  ask: (task, message) => ipcRenderer.invoke("ask", task, message),
  stop: (task) => ipcRenderer.invoke("stop", task),
  revealOwn: (file) => ipcRenderer.invoke("revealOwn", file),
  revealSaved: () => ipcRenderer.invoke("revealSaved"),
  onSaved: (listener) => {
    const on = (_: unknown, name: string) => listener(name);
    ipcRenderer.on("saved", on);
    return () => ipcRenderer.off("saved", on);
  },
  mark: (project) => ipcRenderer.invoke("mark", project),
  changes: (project, since) => ipcRenderer.invoke("changes", project, ...(since ? [since] : [])),
  undo: (project, shown, since) => ipcRenderer.invoke("undo", project, shown, ...(since ? [since] : [])),
  takeBack: (project, back) => ipcRenderer.invoke("takeBack", project, back),
  aboutCommit: (project, files, since) => ipcRenderer.invoke("aboutCommit", project, files, since),
  branches: (project) => ipcRenderer.invoke("branches", project),
  pageOf: (project) => ipcRenderer.invoke("pageOf", project),
  switchBranch: (project, name, make) => ipcRenderer.invoke("switchBranch", project, name, make),
  commit: (project, shown, message, since) => ipcRenderer.invoke("commit", project, shown, message, since),
  list: (project, folder) => ipcRenderer.invoke("list", project, folder),
  read: (project, file) => ipcRenderer.invoke("read", project, file),
  write: (project, file, was, text) => ipcRenderer.invoke("write", project, file, was, text),
  reveal: (project, file) => ipcRenderer.invoke("reveal", project, ...(file ? [file] : [])),
  openShell: (shell, project, cols, rows) => ipcRenderer.invoke("openShell", shell, project, cols, rows),
  writeShell: (shell, text) => ipcRenderer.send("shell", "write", shell, text),
  sizeShell: (shell, cols, rows) => ipcRenderer.send("shell", "size", shell, cols, rows),
  drawnShell: (shell, count) => ipcRenderer.send("shell", "drawn", shell, count),
  closeShell: (shell) => ipcRenderer.send("shell", "close", shell),
  onShell: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("shellNews", on);
    return () => ipcRenderer.off("shellNews", on);
  },
  goPage: (page, address, take, task) => ipcRenderer.invoke("goPage", page, address, take, task),
  actPage: (page, what) => ipcRenderer.send("actPage", page, what),
  ownPage: (page, task) => ipcRenderer.send("ownPage", page, task),
  placePage: (page, place) => ipcRenderer.invoke("placePage", page, place),
  picturePage: (page) => ipcRenderer.invoke("picturePage", page),
  stillPage: (page) => ipcRenderer.invoke("stillPage", page),
  keepKeys: (keys) => ipcRenderer.send("keepKeys", keys),
  onPage: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("pageNews", on);
    return () => ipcRenderer.off("pageNews", on);
  },
  lendOnce: (task, ask, page, url) => ipcRenderer.send("lendOnce", task, ask, page, url),
  pickOnPage: (page) => ipcRenderer.invoke("pickOnPage", page),
  readBoard: (task, session) => ipcRenderer.invoke("readBoard", task, session),
  readData: (project, files) => ipcRenderer.invoke("readData", project, files),
  runPage: (html, apart) => ipcRenderer.invoke("runPage", html, apart),
  printPages: (sheets) => ipcRenderer.invoke("printPages", sheets),
  printDocument: (html) => ipcRenderer.invoke("printDocument", html),
  saveFolder: (name, files) => ipcRenderer.invoke("saveFolder", name, files),
  paste: () => ipcRenderer.send("paste"),
  keepBoard: (task, session, board) => ipcRenderer.invoke("keepBoard", task, session, board),
  onBoard: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("boardNews", on);
    return () => ipcRenderer.off("boardNews", on);
  },
  readComments: (task, session) => ipcRenderer.invoke("readComments", task, session),
  changeComments: (task, session, deeds) => ipcRenderer.invoke("changeComments", task, session, deeds),
  onComments: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("commentNews", on);
    return () => ipcRenderer.off("commentNews", on);
  },
  lastPages: () => ipcRenderer.invoke("lastPages"),
  localServers: () => ipcRenderer.invoke("localServers"),
  clearPages: () => ipcRenderer.invoke("clearPages"),
  skillSources: () => ipcRenderer.invoke("skillSources"),
  findSkills: (source) => ipcRenderer.invoke("findSkills", source),
  bringSkills: (chosen) => ipcRenderer.invoke("bringSkills", chosen),
  signInSources: () => ipcRenderer.invoke("signInSources"),
  readSignIns: (from) => ipcRenderer.invoke("readSignIns", from),
  bringSignIns: (sites) => ipcRenderer.invoke("bringSignIns", sites),
  dropSignIns: () => ipcRenderer.send("dropSignIns"),
  savedLogins: () => ipcRenderer.invoke("savedLogins"),
  saveLogin: (login, password) => ipcRenderer.invoke("saveLogin", login, password),
  dropLogin: (login) => ipcRenderer.invoke("dropLogin", login),
  openOutside: (address) => ipcRenderer.invoke("openOutside", address),
  notify: (task, about, title, body) => ipcRenderer.send("notify", task, about, title, body),
  working: (on, awake) => ipcRenderer.send("working", on, awake),
  showProgram: (task) => ipcRenderer.invoke("showProgram", task),
  pictureProgram: (task, since, side) => ipcRenderer.invoke("pictureProgram", task, since, side),
  onComputer: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("computerNews", on);
    return () => ipcRenderer.off("computerNews", on);
  },
  onAsk: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("ownAsks", on);
    return () => ipcRenderer.off("ownAsks", on);
  },
  answerAsk: (id, allow, why, chosen) => ipcRenderer.send("answerAsk", id, allow, why, chosen),
  typeLogin: (id, typed) => ipcRenderer.send("typeLogin", id, typed),
  signInAlone: (id) => ipcRenderer.send("signInAlone", id),
  onCalled: (listener) => {
    const on = (_: unknown, task: string) => listener(task);
    ipcRenderer.on("called", on);
    return () => ipcRenderer.off("called", on);
  },
  onNews: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("news", on);
    return () => ipcRenderer.off("news", on);
  },
  pathOf: (project, file) => ipcRenderer.invoke("pathOf", project, webUtils.getPathForFile(file)),
  pickFolder: (project) => ipcRenderer.invoke("pickFolder", project),
  commandOutput: (task, id) => ipcRenderer.invoke("commandOutput", task, id),
  findFiles: (project, text) => ipcRenderer.invoke("findFiles", project, text),
};
contextBridge.exposeInMainWorld("studio", bridge);
