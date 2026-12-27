// Pure. A tool call as the protocol tells it, bit by bit, and what the window shows of it: the name of the tool that does
// the same in pure, and what it was given.
import { fields, isObject, type Json, words } from "./read.ts";

export interface Diff {
  path: string;
  /** Null for a new file. */
  old: string | null;
  now: string;
}

export interface Call {
  id: string;
  title: string;
  kind: string;
  status: string;
  raw: Json;
  /** What a program that does not say it in fields was given. */
  given: string;
  paths: string[];
  diffs: Diff[];
  text: string;
  pictures: { mediaType: string; data: string }[];
}

/** What the window is told of a call: once for each file that it changes. */
export interface Shown {
  id: string;
  name: string;
  input: Json;
}

/** What is left of a line around code when a title or an output is set in Markdown. */
const bare = (title: string): string => title.replace(/^`([^`]+)`$/, "$1");
const unfenced = (text: string): string => /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(text)?.[1] ?? text;

/** The call after an update, which names only what is new in it; its content comes whole. */
export function updated(before: Call | undefined, update: Json): Call {
  const call: Call = before ?? {
    id: words(update.toolCallId),
    title: "",
    kind: "other",
    status: "pending",
    raw: {},
    given: "",
    paths: [],
    diffs: [],
    text: "",
    pictures: [],
  };
  const next: Call = {
    ...call,
    title: words(update.title) || call.title,
    kind: words(update.kind) || call.kind,
    status: words(update.status) || call.status,
    ...(isObject(update.rawInput) && { raw: update.rawInput }),
    ...(typeof update.rawInput === "string" && { given: update.rawInput }),
  };
  if (Array.isArray(update.locations)) next.paths = update.locations.flatMap((l) => words(fields(l).path) || []);
  if (Array.isArray(update.content)) Object.assign(next, contentOf(update.content));
  const out = fields(update.rawOutput).output ?? update.rawOutput;
  if (!next.text && typeof out === "string") next.text = out;
  return next;
}

function contentOf(content: unknown[]): Pick<Call, "diffs" | "text" | "pictures"> {
  const all: Pick<Call, "diffs" | "text" | "pictures"> = { diffs: [], text: "", pictures: [] };
  for (const c of content) {
    const { type, content: block, path, oldText, newText } = fields(c);
    if (type === "diff" && typeof path === "string" && typeof newText === "string")
      all.diffs.push({ path, old: typeof oldText === "string" ? oldText : null, now: newText });
    if (type !== "content") continue;
    const b = fields(block);
    if (b.type === "text") all.text += `${all.text ? "\n" : ""}${unfenced(words(b.text))}`;
    if (b.type === "image") all.pictures.push({ mediaType: words(b.mimeType), data: words(b.data) });
  }
  return all;
}

/** The command that a call runs, where it says so; a list of words is one too. */
const commandIn = (v: unknown): string =>
  Array.isArray(v) ? v.map((w) => (/^[^\s"']+$/.test(String(w)) ? String(w) : JSON.stringify(w))).join(" ") : words(v);
const commandOf = ({ raw }: Call): string => commandIn(raw.command) || commandIn(raw.cmd);

/** Unchanged lines that stay on each side of a change. */
const NEAR = 3;

/** Only the part of two texts where they differ: agents send the whole file, and nobody looks for the change in it. */
export function around(old: string, now: string): { old_text: string; new_text: string } {
  const [a, b] = [old.split("\n"), now.split("\n")];
  const most = Math.min(a.length, b.length);
  let head = 0;
  while (head < most && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < most - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  const cut = (lines: string[]) => lines.slice(Math.max(0, head - NEAR), lines.length - Math.max(0, tail - NEAR)).join("\n");
  return { old_text: cut(a), new_text: cut(b) };
}

const changing = ({ path, old, now }: Diff): Omit<Shown, "id"> =>
  old === null ? { name: "write", input: { path, content: now } } : { name: "edit", input: { path, edits: [around(old, now)] } };

/** Tools of pure that do what a kind of the protocol says, and the field that tells what it is done to. */
const KINDS: Record<string, [name: string, field: string, from: string[]]> = {
  read: ["read", "path", ["path", "filePath", "file_path"]],
  edit: ["edit", "path", ["path", "filePath", "file_path"]],
  delete: ["delete", "path", ["path", "filePath", "file_path"]],
  move: ["move", "path", ["path", "from", "source"]],
  search: ["grep", "pattern", ["pattern", "query"]],
  fetch: ["web_fetch", "url", ["url", "query"]],
};
/** Of one with no such tool only the title says what it does. */
const OTHER = "tool";

/** What stands in the conversation for a call. */
export function shown(call: Call): Shown[] {
  if (call.diffs.length) return call.diffs.map((d, i) => ({ id: i ? `${call.id}#${i + 1}` : call.id, ...changing(d) }));
  if (call.kind === "execute")
    return [{ id: call.id, name: "shell", input: { command: commandOf(call) || bare(call.title) || call.given } }];
  // A tool of an MCP server has a name of its own in the window, which shows what it was given.
  if (/^mcp__.+?__./.test(call.title)) return [{ id: call.id, name: call.title, input: call.raw }];
  const [name, field, from] = KINDS[call.kind] ?? [OTHER, "name", []];
  const onFiles = field === "path" && call.paths[0];
  const said = from.map((k) => words(call.raw[k])).find(Boolean);
  return [{ id: call.id, name, input: { [field]: onFiles || said || bare(call.title) || call.id } }];
}

export interface Question extends Omit<Shown, "id"> {
  /** What the call would do, as pure names it: "write" for a change of files, "exec" for a command. */
  permission: string;
  /** The agent's own words for it, where they say more. */
  reason: string;
}

/**
 * What the user is asked about. Nothing that the call was given is left out, whatever the agent calls it: a command
 * is always shown as one, and of several files each. That it works in the folder of the task, `cwd`, goes without saying.
 */
export function asked(call: Call, cwd = ""): Question {
  const command = commandOf(call);
  const writes = ["edit", "delete", "move"].includes(call.kind) || call.diffs.length > 0;
  const permission = command || call.kind === "execute" ? "exec" : writes ? "write" : "other";
  const told = (input: Json): string => {
    if (call.title === shown(call)[0]?.name) return "";
    // A title that is only the name of the file that is shown says nothing more.
    const seen = Object.values(input).flatMap((v) => (typeof v === "string" ? [v, v.split(/[\\/]/).at(-1)] : []));
    // Nor does one that is only the name of the tool.
    const named = shown(call)[0]?.name.replaceAll("_", "") === call.title.toLowerCase();
    return call.title && !named && !seen.includes(call.title) && !seen.includes(bare(call.title)) ? call.title : "";
  };
  if (!command && call.diffs.length === 1) {
    const { name, input } = changing(call.diffs[0]!);
    return { name, input, permission, reason: told(input) };
  }
  const first = command ? { name: "shell", input: { command } } : shown({ ...call, diffs: [] })[0]!;
  const input: Json = { ...first.input };
  const seen = new Set<unknown>(Object.values(input));
  const known = (v: unknown) => seen.has(v) || (!!command && commandIn(v) === command);
  for (const [k, v] of Object.entries(call.raw)) if (!(k in input) && !known(v) && !(k === "cwd" && cwd && v === cwd)) input[k] = v;
  if (call.given && !seen.has(call.given)) input.input = call.given;
  for (const { path, old, now } of call.diffs) input[path] = signs(old, now);
  const all = new Set(Object.values(input));
  const others = call.paths.filter((p) => !all.has(p) && !(p in input));
  if (others.length) input.files = others.join("\n");
  // `edit` without lines to show is no change that one could read.
  return { name: first.name, input, permission, reason: told(input) };
}

/** A change as text, for a call that makes several. */
function signs(old: string | null, now: string): string {
  const { old_text, new_text } = old === null ? { old_text: "", new_text: now } : around(old, now);
  const each = (text: string, sign: string) => (text ? text.split("\n").map((l) => `${sign} ${l}`) : []);
  return [...each(old_text, "-"), ...each(new_text, "+")].join("\n");
}
