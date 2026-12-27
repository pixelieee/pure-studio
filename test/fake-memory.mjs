// The part of the fake agent that remembers. As with pure, all processes share it: FAKE_MEMORY names the file that it is
// in, and without one this pure is from before it.
import fs from "node:fs";
import path from "node:path";

const { FAKE_MEMORY } = process.env;
export const remembers = !!FAKE_MEMORY;
const LIMIT = 4096;
const day = () => new Date().toISOString().slice(0, 10);

const read = () => ({ global: "", project: "", suggestions: [], last: 0, ...JSON.parse(fs.readFileSync(FAKE_MEMORY, "utf8")) });
/** In one go over what is there, so that nobody finds the file empty meanwhile. Spaces after the end mean nothing in JSON. */
function write(now) {
  const text = Buffer.from(JSON.stringify(now));
  const file = fs.openSync(FAKE_MEMORY, "r+");
  fs.writeSync(file, Buffer.concat([text, Buffer.alloc(Math.max(0, fs.fstatSync(file).size - text.length), " ")]));
  fs.closeSync(file);
}

const reply = (more = {}) => {
  const now = read();
  return {
    type: "memory",
    off: !!now.off,
    limit: LIMIT,
    files: ["global", "project"].map((level) => {
      const bytes = Buffer.byteLength(now[level]);
      return { level, path: path.join(path.dirname(FAKE_MEMORY), `${level}.md`), text: now[level], bytes, given: Math.min(bytes, LIMIT) };
    }),
    suggestions: now.suggestions,
    saved,
    ...more,
  };
};

function add(level, text) {
  const now = read();
  if (now[level].includes(`: ${text}\n`)) throw new Error(`nothing to save: ${level}.md says that already`);
  const line = `- ${day()}: ${text}`;
  if (Buffer.byteLength(`${now[level]}${line}\n`) > LIMIT) throw new Error(`not saved: ${level}.md is full. It has too much of it`);
  write({ ...now, [level]: `${now[level]}${line}\n` });
  return { added: { level, line } };
}

/** What the model would remember; it waits for the user. */
export function suggest(session, text, outside = [], level = "project") {
  const now = read();
  const one = { id: now.last + 1, level, text, time: Date.now(), session, outside };
  write({ ...now, last: one.id, suggestions: [...now.suggestions, one] });
}

/** What the model changed by itself. It is this process's, as in pure. */
let saved = [];
let changes = 0;

/** The model remembers by itself: a line, one in the place of another, or it takes one out. */
export function keep({ text, replaces }) {
  const now = read();
  const old = now.project.split("\n").find((l) => replaces && l.endsWith(`: ${replaces}`));
  if (old) write({ ...now, project: now.project.replace(`${old}\n`, "") });
  const change = { n: ++changes, ...(text ? add("project", text) : {}), ...(old ? { removed: { level: "project", line: old } } : {}) };
  saved.push(change);
}

const REQUESTS = {
  memory: () => ({}),
  undo_memory({ n }) {
    const change = saved.find((c) => c.n === n);
    if (!change) throw new Error("nothing to take back: that goes for the changes of memory since pure started, each once");
    const { added, removed } = change;
    saved = saved.filter((c) => c !== change);
    if (added) REQUESTS.forget(added);
    if (removed) add(removed.level, removed.line.replace(/^- [\d-]+: /, ""));
    return {};
  },
  remember: ({ level = "project", text }) => add(level, text),
  accept_memory({ id, level, text }) {
    const one = read().suggestions.find((s) => s.id === id);
    if (!one) throw new Error(`no suggestion ${id} waits`);
    if (read()[level ?? one.level].includes(`: ${text ?? one.text}\n`)) {
      REQUESTS.drop_memory({ id });
      throw new Error(`memory says that already, so suggestion ${id} no longer waits`);
    }
    const added = add(level ?? one.level, text ?? one.text);
    REQUESTS.drop_memory({ id });
    return added;
  },
  drop_memory({ id }) {
    const now = read();
    write({ ...now, suggestions: now.suggestions.filter((s) => s.id !== id) });
    return {};
  },
  forget({ level, line }) {
    const now = read();
    const lines = now[level].split("\n");
    const at = lines.lastIndexOf(line);
    if (at < 0) throw new Error(`nothing to take back: ${level}.md has no such line any more`);
    write({ ...now, [level]: lines.toSpliced(at, 1).join("\n") });
    // With "plain" in the file it is a pure that can't put a line back.
    return now.plain ? {} : { removed: { level, line, at } };
  },
  restore_memory({ level, line, at }) {
    const now = read();
    write({ ...now, [level]: now[level].split("\n").toSpliced(at, 0, line).join("\n") });
    return { added: { level, line } };
  },
};

/** The reply to a request about it, or undefined when it is about something else. */
export function aboutMemory(m) {
  if (!remembers || !Object.hasOwn(REQUESTS, m.type)) return undefined;
  try {
    return reply(REQUESTS[m.type](m));
  } catch (e) {
    return { type: "error", message: e.message };
  }
}
