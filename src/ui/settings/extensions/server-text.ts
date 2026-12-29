// An MCP server as text: its command on one line, its configuration as a README shows it, and why it did not start.
import type { Word } from "../../words.ts";

export interface Pair {
  name: string;
  value: string;
  /** Saved already; pure never tells its value. An empty one leaves it as it is. */
  kept?: true;
}

/** What the form about a server holds. */
export interface Draft {
  name: string;
  kind: "command" | "url";
  /** The program with what it is given, as one would type it. */
  command: string;
  url: string;
  /** Environment variables of a command, headers of an address. */
  pairs: Pair[];
  /** What a pasted configuration says besides. */
  rest: Record<string, unknown>;
}

export const EMPTY: Draft = { name: "", kind: "command", command: "", url: "", pairs: [], rest: {} };

/** The words of a command line. Quotes keep blanks; a backslash is only a backslash, as Windows paths need it. */
export function splitCommand(line: string): string[] {
  const words: string[] = [];
  let word: string | null = null;
  let quote = "";
  for (const c of line) {
    if (quote) {
      if (c === quote) quote = "";
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= "";
    } else if (/\s/.test(c)) {
      if (word !== null) words.push(word);
      word = null;
    } else word = (word ?? "") + c;
  }
  return word === null ? words : [...words, word];
}

/** The line that `splitCommand` takes apart into these words. */
export const joinCommand = (words: readonly string[]): string =>
  words
    .map((w) => {
      if (w && !/[\s"']/.test(w)) return w;
      if (!w.includes('"')) return `"${w}"`;
      // Double quotes stand in single ones, everything else in double ones.
      return w
        .split(/("+)/)
        .filter(Boolean)
        .map((part) => (part[0] === '"' ? `'${part}'` : `"${part}"`))
        .join("");
    })
    .join(" ");

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
const isServer = (v: unknown): v is Fields => isFields(v) && (typeof v.command === "string" || typeof v.url === "string");
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const pairsOf = (v: unknown): Pair[] => (isFields(v) ? Object.entries(v).map(([name, value]) => ({ name, value: String(value) })) : []);

/** Kept from a pasted configuration. Not what lets its tools run unasked: that is for the user to decide. */
const REST = ["cwd", "type", "protocol", "timeouts"];

export function draftOf(name: string, s: Fields): Draft {
  const url = typeof s.url === "string" ? s.url : "";
  return {
    name,
    kind: url ? "url" : "command",
    command: joinCommand([...(typeof s.command === "string" ? [s.command] : []), ...texts(s.args)]),
    url,
    pairs: pairsOf(url ? s.headers : s.env),
    rest: Object.fromEntries(Object.entries(s).filter(([k]) => REST.includes(k))),
  };
}

/**
 * The servers in a configuration as READMEs show it: a whole file of Claude, Cursor or VS Code, or only the part about one
 * server, also without the outer braces. Nothing for any other text.
 */
export function readConfig(text: string): Draft[] {
  const whole = text.trim().replace(/,$/, "");
  const parse = (json: string): unknown => {
    try {
      return JSON.parse(json);
    } catch {
      return null;
    }
  };
  const found = whole.startsWith("{") ? parse(whole) : whole.startsWith('"') ? parse(`{${whole}}`) : null;
  if (!isFields(found)) return [];
  const { mcpServers, servers, mcp } = found;
  if (isServer(found)) return [draftOf("", found)];
  const inside = [mcpServers, servers, isFields(mcp) && mcp.servers].find(isFields) ?? found;
  return Object.entries(inside).flatMap(([name, s]) => (isServer(s) ? [draftOf(name, s)] : []));
}

/** What `save_mcp` takes: all of a new server, or only what changed in one that is there. */
export function patchOf(draft: Draft, was: Draft | null): Fields {
  const pairs = draft.pairs.filter((p) => p.name.trim());
  const values: Record<string, string | null> = {};
  for (const p of was?.pairs ?? []) if (!pairs.some((q) => q.name.trim() === p.name)) values[p.name] = null;
  for (const p of pairs) if (!p.kept || p.value) values[p.name.trim()] = p.value;
  const said = Object.keys(values).length > 0;
  const other = !!was && was.kind !== draft.kind;
  if (draft.kind === "url")
    return {
      ...(was ? {} : draft.rest),
      ...(other && { command: null, args: null, env: null }),
      ...(draft.url.trim() !== was?.url && { url: draft.url.trim() }),
      ...(said && { headers: values }),
    };
  const [command = "", ...args] = splitCommand(draft.command);
  return {
    ...(was ? {} : draft.rest),
    ...(other && { url: null, headers: null, type: null, protocol: null }),
    ...((other || draft.command !== was?.command) && { command, args }),
    ...(said && { env: values }),
  };
}

const TROUBLES: [RegExp, Word][] = [
  [/not on PATH|ENOENT|not found: |cannot find/i, "找不到这个命令，可能还没有安装"],
  [/timed out|no answer within|did not answer/i, "等待超时，没有回应"],
  [/\b(401|403)\b|unauthorized|forbidden/i, "密钥无效或没有权限"],
  [/\b404\b/, "这个地址上没有 MCP 服务"],
  [/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|fetch failed|ECONNRESET/i, "无法连接到这个地址"],
  [/closed|exited|disconnected|ended/i, "启动后意外退出"],
];
/** Why a server does not run, in a plain sentence; null when only its own words can say it. */
export const troubleOf = (error: string): Word | null => TROUBLES.find(([about]) => about.test(error))?.[1] ?? null;
