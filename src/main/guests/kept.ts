// The conversations that the window had with other agents. The agents keep what was said; here stands only where to find
// it again: which agent, its own name for the conversation, the folder and a title.
import fs from "node:fs";
import type { SessionMeta } from "../../shared/protocol.ts";
import { isObject, items, words } from "./read.ts";

export interface Conversation {
  /** The maker's id, and the agent's name for it. */
  agent: string;
  session: string;
  cwd: string;
  title: string;
  /** The user gave it that title. */
  named?: true;
  updated: number;
}

/** So many are remembered, the latest first. */
const MOST = 1000;

/** The name of a conversation in this app: no two agents, and not pure, have the same one. */
export const keyOf = ({ agent, session }: Pick<Conversation, "agent" | "session">): string => `${agent}:${session}`;

function check(v: unknown): Conversation[] {
  return items(v).flatMap((c) => {
    if (!isObject(c)) return [];
    const { agent, session, cwd, title, named, updated } = c;
    if (![agent, session, cwd].every((s) => typeof s === "string" && s)) return [];
    return [
      {
        agent: words(agent),
        session: words(session),
        cwd: words(cwd),
        title: words(title),
        ...(named === true && { named }),
        updated: Number(updated) || 0,
      },
    ];
  });
}

export class Kept {
  readonly #file: string;
  #all: Conversation[];

  constructor(file: string) {
    this.#file = file;
    try {
      this.#all = check(JSON.parse(fs.readFileSync(file, "utf8")));
    } catch {
      this.#all = []; // no file yet, or a damaged one
    }
  }

  of(key: string): Conversation | undefined {
    return this.#all.find((c) => keyOf(c) === key);
  }

  /** Those of a folder, for the sidebar. */
  in(cwd: string): SessionMeta[] {
    return this.#all
      .filter((c) => c.cwd === cwd)
      .map((c) => ({ id: keyOf(c), cwd, title: c.title, model: "", updated: c.updated, agent: c.agent }));
  }

  put(one: Conversation): void {
    this.#all = [one, ...this.#all.filter((c) => keyOf(c) !== keyOf(one))].slice(0, MOST);
    const next = `${this.#file}.new`;
    try {
      fs.writeFileSync(next, JSON.stringify(this.#all, null, 2));
      fs.renameSync(next, this.#file);
    } catch {} // a full disk is no reason to stop a task; this run still knows it
  }
}
