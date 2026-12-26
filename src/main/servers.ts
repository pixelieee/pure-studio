// The servers that run on this computer now, for a new web page. The system is asked who listens; the servers themselves
// are not, as one that waits for a single visitor, such as a sign-in, would take that for its visitor.
import { execFile } from "node:child_process";
import path from "node:path";
import type { LocalServer } from "../shared/bridge.ts";
import { onPath } from "./programs.ts";

/** Who listens where, as the system tells it. */
export interface Listener {
  host: string;
  port: number;
  program: string;
}

/** What web pages are developed with. Everything else that listens belongs to the system or to another app. */
const PROGRAMS =
  /^(node|bun|deno|python[\d.]*|ruby|php|java|dotnet|hugo|caddy|nginx|httpd|apache2|docker-proxy|com\.docker\.backend|wslrelay)$/i;
/** Ports that are no page: debuggers and databases. */
const NO_PAGE = new Set([9229, 3306, 5432, 6379, 27017]);
/** From here on the system gives out ports by itself, to helpers that nobody opens. */
const GIVEN = 49_152;
/** Windows takes a second to name its programs, and many on a machine that is busy. */
const TIME_MS = 20_000;

/** `netstat -ano` and `tasklist /fo csv /nh`. The words in them are in the language of Windows, the order is the same. */
export function fromWindows(ports: string, tasks: string): Listener[] {
  const names = new Map([...tasks.matchAll(/^"([^"]+)","(\d+)"/gm)].map(([, name, id]) => [id, name!.replace(/\.exe$/i, "")]));
  // What listens has nobody at the other end.
  const lines = ports.matchAll(/^\s*TCP\s+(\S+):(\d+)\s+(?:0\.0\.0\.0|\[::\]):0\s+.*?(\d+)\s*$/gm);
  return [...lines].map(([, host, port, id]) => ({ host: host!, port: Number(port), program: names.get(id) ?? "" }));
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

/** Those that may have a page to show, each port once. */
export function pagesOf(all: Listener[]): LocalServer[] {
  const found = all.filter(
    ({ host, port, program }) =>
      /^(127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|\*)$/.test(host) &&
      (port >= 1024 || port === 80) &&
      port < GIVEN &&
      !NO_PAGE.has(port) &&
      PROGRAMS.test(program),
  );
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

/** Asked anew each time: an answer that is still on its way may be older than the server one looks for. */
export async function localServers(): Promise<LocalServer[]> {
  if (process.platform === "win32") {
    const system = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
    const [ports, tasks] = await Promise.all([
      says(path.join(system, "netstat.exe"), ["-ano"]),
      says(path.join(system, "tasklist.exe"), ["/fo", "csv", "/nh"]),
    ]);
    return pagesOf(fromWindows(ports, tasks));
  }
  if (process.platform === "darwin") return pagesOf(fromMac(await says("/usr/sbin/lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fcn"])));
  return pagesOf(fromLinux(await says(onPath("ss"), ["-ltnpH"])));
}
