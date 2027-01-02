// A small MCP server inside the main process, over streamable HTTP: how an agent process reaches the tools of this app.
// It listens on this computer only. Whoever calls has to name the secret that one agent process was given, and to come
// from no web page: a page in a tab can send requests to this port too.
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

/** The versions of the protocol that this knows, the latest first. They differ in nothing that is used here. */
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
/** The most that a request may hold, in bytes. */
const MOST = 1024 * 1024;
/** So often, in ms, a space goes ahead of an answer that takes long, as when the user is asked: clients give up on one that says nothing. */
const ALIVE = 60_000;
const HOST = "127.0.0.1";
const PATH = "/mcp";

/** A tool as the agent is told of it. */
export interface ToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { title: string; readOnlyHint: boolean; destructiveHint?: boolean; openWorldHint: boolean };
}

/** What a tool gives back. */
export type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

/** Runs a tool. What it throws goes to the model in its words. `signal`: nobody waits for the answer any more. */
export type Runs = (tool: string, input: Record<string, unknown>, signal: AbortSignal) => Promise<Content[]>;

/** The tools as one agent process is told of them, when that differs. */
export type Told = (tools: readonly ToolInfo[]) => Promise<readonly ToolInfo[]>;

/** One agent process that may call. */
interface Guest {
  begin: () => Runs;
  told: Told;
  sessions: Map<string, Session>;
}
/** One client of it: a worker of a swarm has the secret of its lead, and is a client of its own. */
interface Session {
  runs: Runs;
  calls: Map<string | number, AbortController>;
}

/** How to call it, and how to put an end to that. */
export interface Entry {
  url: string;
  secret: string;
  end(): void;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
/** Looked up by this, so that the time it takes says nothing about the secrets there are. */
const JSON_TYPE = { "content-type": "application/json" };
const digest = (secret: string): string => createHash("sha256").update(secret).digest("hex");

export class ToolServer {
  private readonly tools: readonly ToolInfo[];
  private readonly guests = new Map<string, Guest>();
  private readonly server = http.createServer((q, a) => void this.answer(q, a).catch(() => a.destroy()));
  private readonly last: (text: string) => Promise<string>;
  private readonly alive: number;
  private port = 0;

  /** `last`: every text of a result, and of what went wrong, goes through this and then to the agent. `alive`: see ALIVE. */
  constructor(tools: readonly ToolInfo[], last: (text: string) => Promise<string>, alive = ALIVE) {
    this.tools = tools;
    this.last = last;
    this.alive = alive;
  }

  /** Begin to listen, on a free port. */
  listen(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(0, HOST, () => {
        this.port = (this.server.address() as AddressInfo).port;
        resolve();
      });
    });
  }

  close(): void {
    this.port = 0;
    this.server.close();
    this.server.closeAllConnections();
  }

  /** Let one agent process in, by a secret of its own. Null while this does not listen. `begin`: a client of it has come. */
  admit(begin: () => Runs, told: Told = async (tools) => tools): Entry | null {
    if (!this.port) return null;
    const secret = randomBytes(32).toString("hex");
    const guest: Guest = { begin, told, sessions: new Map() };
    this.guests.set(digest(secret), guest);
    return {
      url: `http://${HOST}:${this.port}${PATH}`,
      secret,
      end: () => {
        this.guests.delete(digest(secret));
        for (const { calls } of guest.sessions.values()) for (const call of calls.values()) call.abort();
      },
    };
  }

  private async answer(q: http.IncomingMessage, a: http.ServerResponse): Promise<void> {
    const end = (status: number, body?: Json) => {
      if (!a.headersSent) a.writeHead(status, body && JSON_TYPE);
      a.end(body && JSON.stringify(body));
    };
    // A name that somebody else points at this computer is in "Host", and a browser says in "Origin" which page asks.
    if (q.headers.host !== `${HOST}:${this.port}` || q.headers.origin !== undefined) return end(403);
    const guest = this.guests.get(digest(/^Bearer (\w+)$/.exec(q.headers.authorization ?? "")?.[1] ?? ""));
    if (!guest) return end(401);
    if (q.url !== PATH) return end(404);
    const id = String(q.headers["mcp-session-id"] ?? "");
    if (q.method === "DELETE") return end(guest.sessions.delete(id) ? 200 : 404);
    // It has nothing to say by itself, so there is no stream to listen to.
    if (q.method !== "POST") return end(405);
    if (!/^application\/json\b/.test(q.headers["content-type"] ?? "")) return end(415);
    const text = await read(q);
    if (text === null) return end(413);
    let m: unknown;
    try {
      m = JSON.parse(text);
    } catch {
      return end(400, fault(null, -32700, "not JSON"));
    }
    if (!isObject(m) || typeof m.method !== "string") return end(400, fault(null, -32600, "expected one request"));
    if (m.method === "initialize") {
      const began = String(randomBytes(16).toString("hex"));
      guest.sessions.set(began, { runs: guest.begin(), calls: new Map() });
      a.setHeader("mcp-session-id", began);
      return end(200, { jsonrpc: "2.0", id: m.id, result: this.hello(m.params) });
    }
    const session = guest.sessions.get(id);
    if (!session) return end(id ? 404 : 400, fault(m.id, -32600, "no such session"));
    const params = isObject(m.params) ? m.params : {};
    if (typeof m.id !== "string" && typeof m.id !== "number") {
      if (m.method === "notifications/cancelled") session.calls.get(params.requestId as string | number)?.abort();
      return end(202);
    }
    if (m.method === "ping") return end(200, { jsonrpc: "2.0", id: m.id, result: {} });
    if (m.method === "tools/list") return end(200, { jsonrpc: "2.0", id: m.id, result: { tools: await guest.told(this.tools) } });
    if (m.method !== "tools/call") return end(200, fault(m.id, -32601, "no such method"));
    const { name, arguments: input = {} } = params;
    if (!this.tools.some((t) => t.name === name) || !isObject(input)) return end(200, fault(m.id, -32602, "no such tool"));
    const call = new AbortController();
    session.calls.set(m.id, call);
    const alive = setInterval(() => {
      if (!a.headersSent) a.writeHead(200, JSON_TYPE);
      a.write(" ");
    }, this.alive);
    a.once("close", () => {
      clearInterval(alive);
      call.abort();
    });
    const { content, ...more } = await session.runs(String(name), input, call.signal).then(
      (content): { content: Content[]; isError?: true } => ({ content }),
      (e: unknown) => ({ content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }], isError: true }),
    );
    const last = async (c: Content): Promise<Content> => (c.type === "text" ? { ...c, text: await this.last(c.text) } : c);
    const result = { content: await Promise.all(content.map(last)), ...more };
    clearInterval(alive);
    session.calls.delete(m.id);
    if (!a.destroyed) end(200, { jsonrpc: "2.0", id: m.id, result });
  }

  private hello(params: unknown): Json {
    const asked = isObject(params) ? params.protocolVersion : undefined;
    return {
      protocolVersion: VERSIONS.find((v) => v === asked) ?? VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: { name: "Pure Studio", version: "1" },
    };
  }
}

const fault = (id: unknown, code: number, message: string): Json => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** The text of a request; null when there is too much of it. */
async function read(q: http.IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of q as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > MOST) return null;
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}
