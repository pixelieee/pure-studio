// The made-up agent's commands in the background: "beside <what it is for>" begins one, a service where it says "serve". It prints to a
// file, as pure's do, one line at its start and then whatever the test writes there. The task is open until the command has ended, and
// that is when the file "end" is in the project. Until then it only waits; with "first" it has something else to do until "come.txt" is there.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const all = new Map();
let folder;
let count = 0;

export const besides = {
  stop(id, by) {
    const c = all.get(id);
    c.end(null, by);
    return c.line;
  },
  stopAll() {
    for (const c of all.values()) if (!c.line.endedAt) c.end(null, "user");
  },
};

export function commandIn(content, { say, out, text, done }, moved = false) {
  const id = `sh-${++count}aaa`;
  const service = content.includes("serve");
  folder ??= fs.mkdtempSync(path.join(os.tmpdir(), "pure-studio-commands-"));
  const file = path.join(folder, `${id}.txt`);
  fs.writeFileSync(file, `\x1b[32mstarting ${id}\x1b[0m\r\n10%\r90%\r`);
  // Where the test finds it.
  fs.writeFileSync("prints.txt", file);
  const line = {
    type: "background_command",
    id,
    command: service ? "npm run dev" : "npm test",
    description: content.slice(7),
    service,
    startedAt: Date.now(),
    file,
  };
  // One that the call "w" has waited for until now.
  const call = moved ? "w" : `c-${id}`;
  if (!moved) say({ type: "tool_call", id: call, name: "shell", input: { command: line.command, background: true } });
  out(line);
  const begin = moved ? `The user moved it to the background after 3s, where it goes on as ${id}.` : `Running in the background as ${id}.`;
  const output = `${begin} You get a notice when it ends.\n\nAll of its output: ${file}`;
  say({ type: "tool_result", id: call, name: "shell", output, isError: false });
  text("已经在后台运行。");
  const timer = setInterval(() => fs.existsSync("end") && end(3), 20);
  const end = (exitCode, stoppedBy) => {
    clearInterval(timer);
    Object.assign(line, { endedAt: Date.now(), exitCode, ...(stoppedBy && { stoppedBy }) });
    out(line);
    if (!service && !stoppedBy) done();
  };
  all.set(id, { line, end });
  if (service) done();
  else if (!content.includes("first")) say({ type: "waiting" });
  else {
    const work = setInterval(() => {
      if (!fs.existsSync("come.txt")) return;
      clearInterval(work);
      say({ type: "waiting" });
    }, 20);
  }
}
process.on("exit", () => folder && fs.rmSync(folder, { recursive: true, force: true }));
