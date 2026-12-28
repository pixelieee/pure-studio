// Pure. What Codex's app server tells of its work, put into the updates of the Agent Client Protocol, which the
// conversation understands. The shapes are those that `codex app-server generate-ts` writes.
import { fields, isObject, items, type Json, words } from "../guests/read.ts";

const STATUS: Record<string, string> = { inProgress: "in_progress", completed: "completed", failed: "failed", declined: "failed" };
const PLAN: Record<string, string> = { inProgress: "in_progress", completed: "completed" };

const text = (t: string): Json => ({ type: "content", content: { type: "text", text: t } });
export const said = (messageId: string, t: string): Json => ({
  sessionUpdate: "agent_message_chunk",
  messageId,
  content: { type: "text", text: t },
});
export const thought = (messageId: string, t: string): Json => ({ ...said(messageId, t), sessionUpdate: "agent_thought_chunk" });

/** One word of a command line without its quotes; null when it is more than one. */
function unquoted(word: string): string | null {
  const parts = word.match(/'[^']*'|"(?:[^"\\]|\\.)*"|\\.|[^\s'"\\]+/g) ?? [];
  if (parts.join("") !== word) return null;
  return parts
    .map((p) => (p[0] === "'" ? p.slice(1, -1) : p[0] === '"' ? p.slice(1, -1).replace(/\\(["$`\\])/g, "$1") : p.replace(/^\\/, "")))
    .join("");
}

const SHELL =
  /^(?:"[^"]*[\\/]|[^\s"]*\/)?(?:powershell|pwsh|bash|zsh|sh|cmd)(?:\.exe)?"? (?:-NoProfile )?(?:-Command|-lc|-c|\/c) ([\s\S]+)$/i;

/** The command that it gives to a shell, without the shell: that is always the same one. Whole where it is not sure. */
export function bare(command: string): string {
  const inner = SHELL.exec(command)?.[1];
  return (inner && unquoted(inner)) || command;
}

/** The two sides of a unified diff, as far as it shows them: enough to see the change. */
export function sides(diff: string): { old: string; now: string } {
  const [old, now]: [string[], string[]] = [[], []];
  let inside = false;
  for (const line of diff.split("\n")) {
    if (line.startsWith("@@")) {
      // Between two places lies what did not change.
      if (inside) for (const side of [old, now]) side.push("…");
      inside = true;
      continue;
    }
    if (!inside || line.startsWith("\\")) continue;
    if (line[0] !== "+") old.push(line.slice(1));
    if (line[0] !== "-") now.push(line.slice(1));
  }
  return { old: old.join("\n"), now: now.join("\n") };
}

/** Its changes of files. A new file comes whole, one that goes too, and of the others the difference. */
function changesIn(changes: unknown): { content: Json[]; locations: Json[] } {
  const all = items(changes).map(fields);
  return {
    locations: all.map(({ path }) => ({ path: words(path) })),
    content: all.map(({ path, kind, diff }) => {
      const { type, move_path } = fields(kind);
      if (type === "add") return { type: "diff", path, oldText: null, newText: words(diff) };
      if (type === "delete") return { type: "diff", path, oldText: words(diff), newText: "" };
      const { old, now } = sides(words(diff));
      return { type: "diff", path: words(move_path) ? `${words(path)} → ${words(move_path)}` : path, oldText: old, newText: now };
    }),
  };
}

/** The words in what a tool of a server gave back. */
const wordsIn = (content: unknown): string =>
  items(content)
    .flatMap((c) => words(fields(c).text) || [])
    .join("\n");

/** One of the things that a turn is made of, as it stands now, or as it ended. Null for what the window has no use for. */
export function updateOf(item: Json, over = false): Json | null {
  const id = words(item.id);
  const status = STATUS[words(item.status)] ?? "in_progress";
  const call = (kind: string, title: string, more: Json): Json => ({
    sessionUpdate: "tool_call_update",
    toolCallId: id,
    kind,
    title,
    status: over && status !== "failed" ? "completed" : status,
    ...more,
  });
  switch (item.type) {
    case "commandExecution": {
      const out = words(item.aggregatedOutput);
      const command = bare(words(item.command));
      return call("execute", command, {
        rawInput: { command, cwd: words(item.cwd) },
        ...(out && { content: [text(out)] }),
      });
    }
    case "fileChange":
      return call("edit", "", changesIn(item.changes));
    case "mcpToolCall": {
      const out = words(fields(item.error).message) || wordsIn(fields(item.result).content);
      return call("other", toolOf(words(item.server), words(item.tool)), {
        rawInput: isObject(item.arguments) ? item.arguments : { input: item.arguments },
        ...(out && { content: [text(out)] }),
      });
    }
    case "webSearch": {
      const { query, url } = fields(item.action);
      return call("fetch", words(query) || words(url) || words(item.query), {});
    }
    case "imageView":
      return call("read", words(item.path), { rawInput: { path: words(item.path) } });
    case "collabAgentToolCall":
      return call("other", words(item.tool), { rawInput: { prompt: words(item.prompt) } });
    default:
      return null;
  }
}

/** A tool of an MCP server by the name that it has in pure. */
export const toolOf = (server: string, tool: string): string => `mcp__${server}__${tool}`;

export const planOf = (plan: unknown): Json => ({
  sessionUpdate: "plan",
  entries: items(plan)
    .map(fields)
    .map(({ step, status }) => ({ content: words(step), status: PLAN[words(status)] ?? "pending" })),
});

/** A turn from before, told again. */
export function retold(item: Json): Json[] {
  const id = words(item.id);
  switch (item.type) {
    case "userMessage": {
      const t = items(item.content)
        .flatMap((c) => words(fields(c).text) || [])
        .join("\n");
      return [{ sessionUpdate: "user_message_chunk", messageId: id, content: { type: "text", text: t } }];
    }
    case "agentMessage":
      return [said(id, words(item.text))];
    case "reasoning":
      return items(item.summary).map((s, i) => thought(`${id} ${i}`, words(s)));
    default: {
      const update = updateOf(item, true);
      return update ? [update] : [];
    }
  }
}
