// What a command in the background of a task has printed. The agent writes it to a file of its own, outside of the project, and says
// where: only such a file is read, by the task and the name of the command.
import fs from "node:fs";
import type { CommandOutput } from "../../shared/bridge.ts";
import type { AgentLine } from "../../shared/protocol.ts";
import { plain } from "../guests/program.ts";

/** Without the colours, and of a line that was written over again and again only what stands there last. */
const readable = (text: string): string =>
  plain(text)
    .replaceAll("\r\n", "\n")
    .replace(/^.*\r(?=.)/gm, "");

/** So much of its end is shown. */
const MOST = 256 * 1024;

export class CommandOutputs {
  private readonly files = new Map<string, string>();

  /** Lines of a task's agent. */
  hear(task: string, lines: readonly AgentLine[]): void {
    for (const l of lines) {
      if (l.kind !== "reply" || l.type !== "background_command") continue;
      const { id, file } = l.body;
      if (typeof id === "string" && typeof file === "string") this.files.set(`${task} ${id}`, file);
    }
  }

  /** The last part of it. Throws when there is none, or no longer. */
  async read(task: string, id: string): Promise<CommandOutput> {
    const file = this.files.get(`${task} ${id}`);
    if (!file) throw new Error("no such output");
    const opened = await fs.promises.open(file, "r");
    try {
      const { size } = await opened.stat();
      const from = Math.max(0, size - MOST);
      const { buffer, bytesRead } = await opened.read(Buffer.alloc(size - from), 0, size - from, from);
      const text = buffer.toString("utf8", 0, bytesRead);
      // Cut off somewhere in a line, which may be within a letter: it begins with the next one.
      return { text: readable(from ? text.slice(text.indexOf("\n") + 1) : text), cut: from > 0 };
    } finally {
      await opened.close();
    }
  }
}
