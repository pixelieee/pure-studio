// The servers that run on this computer now, for a new web page. The system is asked who listens; the servers themselves
// are not, as one that waits for a single visitor, such as a sign-in, would take that for its visitor. Windows tells who
// listens at once, but takes its time for the name of a program, so those are asked for once.
import { execFile } from "node:child_process";
import path from "node:path";
import type { LocalServer } from "../../shared/bridge.ts";
import { onPath } from "../system/find-program.ts";

/** Who listens where, as the system tells it. */
export interface Listener {
  host: string;
  port: number;
  program: string;
}
/** One that has only the number of its program so far. */
export type Numbered = Omit<Listener, "program"> & { pid: number };

/** What web pages are developed with. Everything else that listens belongs to the system or to another app. */
const PROGRAMS =
  /^(node|bun|deno|python[\d.]*|ruby|php|java|dotnet|hugo|caddy|nginx|httpd|apache2|docker-proxy|com\.docker\.backend|wslrelay)$/i;
/** Ports that are no page: debuggers and databases. */
const NO_PAGE = new Set([9229, 3306, 5432, 6379, 27017]);
/** From here on the system gives out ports by itself, to helpers that nobody opens. */
const GIVEN = 49_152;
const SYSTEM = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
/** Naming takes Windows half a second, and many on a machine that is busy. */
const TIME_MS = 20_000;

/** `netstat -ano`. The words in it are in the language of Windows, the order is the same. What listens has nobody at the other end. */
export const fromWindows = (ports: string): Numbered[] =>
  [...ports.matchAll(/^\s*TCP\s+(\S+):(\d+)\s+(?:0\.0\.0\.0|\[::\]):0\s+.*?(\d+)\s*$/gm)].map(([, host, port, pid]) => ({
    host: host!,
    port: Number(port),
    pid: Number(pid),
  }));

/** The names of the programs that listen. One that still listens at the same place is the same one, and is not asked for again. */
export class Names {
  private known = new Map<string, string>();
  private readonly ask: (pids: number[]) => Promise<ReadonlyMap<number, string>>;

  constructor(ask: (pids: number[]) => Promise<ReadonlyMap<number, string>>) {
    this.ask = ask;
  }

  async of(all: readonly Numbered[]): Promise<Listener[]> {
    const key = ({ host, port, pid }: Numbered) => `${pid} ${host}:${port}`;
    // Only of those that may have a page.
    const some = all.filter(open);
    const strange = some.filter((l) => !this.known.has(key(l))).map((l) => l.pid);
    const names = strange.length ? await this.ask([...new Set(strange)]) : new Map<number, string>();
    // Another question may have been answered meanwhile. One that has no name yet is asked for the next time.
    const now = some.map((l) => [key(l), this.known.get(key(l)) ?? names.get(l.pid)] as const);
    this.known = new Map(now.filter((one): one is [string, string] => one[1] !== undefined));
    return some.map((l) => ({ host: l.host, port: l.port, program: this.known.get(key(l)) ?? "" }));
  }
}

/** `ss -ltnpH`. */
export const fromLinux = (text: string): Listener[] =>
  [...text.matchAll(/^LISTEN\s+\d+\s+\d+\s+(\S+):(\d+)\s+\S+\s+users:\(\("([^"]+)"/gm)].map(([, host, port, program]) => ({
    host: host!.replace(/%.*/, ""),
    port: Number(port),
    // Newer versions of Node go by the name of their first thread.
    program: program === "MainThread" ? "node" : program!,
  }));

/** `lsof -nP -iTCP -sTCP:LISTEN -Fcn`: a line for each program, and after it one for each place. */
export function fromMac(text: string): Listener[] {
  let program = "";
  const all: Listener[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("c")) program = line.slice(1);
    const place = /^n(.+):(\d+)$/.exec(line);
    if (place) all.push({ host: place[1]!, port: Number(place[2]), program });
  }
  return all;
}

/** Whether a page may be there, by the place alone. */
const open = ({ host, port }: Omit<Listener, "program">): boolean =>
  /^(127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|\*)$/.test(host) && (port >= 1024 || port === 80) && port < GIVEN && !NO_PAGE.has(port);

/** Those that may have a page to show, each port once. */
export function pagesOf(all: Listener[]): LocalServer[] {
  const found = all.filter((l) => open(l) && PROGRAMS.test(l.program));
  return [...new Map(found.map(({ port, program }) => [port, { url: new URL(`http://localhost:${port}`).href, port, program }])).values()]
    .sort((a, b) => a.port - b.port)
    .map(({ url, program }) => ({ url, program: /docker/i.test(program) ? "docker" : program.toLowerCase() }));
}

/** What a program writes; nothing when it is not there or fails, as this is only an offer. */
const says = (file: string | null, args: string[]): Promise<string> =>
  new Promise((resolve) => {
    if (!file) return resolve("");
    execFile(file, args, { timeout: TIME_MS, windowsHide: true, maxBuffer: 8_000_000 }, (_, out) => resolve(out));
  });

/** Not `tasklist`, which waits for a service of Windows: with all processors at work that took it half a minute, and this a few seconds. */
const names = new Names(async (pids) => {
  const script = `Get-Process -Id ${pids.join(",")} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $($_.Name)" }`;
  const shell = path.join(SYSTEM, "WindowsPowerShell", "v1.0", "powershell.exe");
  const said = await says(shell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script]);
  return new Map([...said.matchAll(/^(\d+) (.+?)\s*$/gm)].map(([, pid, name]) => [Number(pid), name!]));
});

/** Asked anew each time: an answer that is still on its way may be older than the server one looks for. */
export async function localServers(): Promise<LocalServer[]> {
  if (process.platform === "win32") return pagesOf(await names.of(fromWindows(await says(path.join(SYSTEM, "netstat.exe"), ["-ano"]))));
  if (process.platform === "darwin") return pagesOf(fromMac(await says("/usr/sbin/lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fcn"])));
  return pagesOf(fromLinux(await says(onPath("ss"), ["-ltnpH"])));
}
