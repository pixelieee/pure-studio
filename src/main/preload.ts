// The only way from the window to the main process: named calls, no Node, no raw IPC.
import { contextBridge, ipcRenderer } from "electron";
import type { Bridge } from "../shared/bridge.ts";

const bridge: Bridge = {
  boot: () => ipcRenderer.invoke("boot"),
  save: (settings) => ipcRenderer.invoke("save", settings),
  pickProject: () => ipcRenderer.invoke("pickProject"),
  start: (task, project) => ipcRenderer.invoke("start", task, project),
  send: (task, message) => ipcRenderer.send("send", task, message),
  ask: (task, message) => ipcRenderer.invoke("ask", task, message),
  stop: (task) => ipcRenderer.invoke("stop", task),
  changes: (project) => ipcRenderer.invoke("changes", project),
  onNews: (listener) => {
    const on = (_: unknown, news: Parameters<typeof listener>[0]) => listener(news);
    ipcRenderer.on("news", on);
    return () => ipcRenderer.off("news", on);
  },
};
contextBridge.exposeInMainWorld("studio", bridge);
