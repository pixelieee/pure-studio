// What the window may ask of the agents: their processes, those of other makers, what waits for the user's word, and the
// desktop programs that they use.
import fs from "node:fs";
import type { Once } from "../browser/once.ts";
import type { Calls } from "../calls.ts";
import type { Computer } from "../computer/computer.ts";
import type { Kept } from "../guests/kept.ts";
import type { Makers } from "../makers/makers.ts";
import type { Copies } from "../project/worker-copies.ts";
import { count, message, text } from "../system/input-checks.ts";
import { typedLogin } from "../web/saved-logins.ts";
import type { CommandOutputs } from "./command-output.ts";
import type { Asks } from "./own-asks.ts";
import type { Skills } from "./skills.ts";
import type { Tasks } from "./tasks.ts";

export interface Agents {
  /** Null when there is no agent to start. */
  tasks: Tasks | null;
  /** The same, or throws why there is none. */
  running: () => Tasks;
  /** Gives a folder back when it is one of the user's projects, or throws. */
  project: (v: unknown) => string;
  /** The app's own folder, for a process before the first project: only to set a key up. */
  home: string;
  copies: Copies;
  outputs: CommandOutputs;
  makers: Makers;
  guests: Kept;
  skills: Skills;
  askFolder: () => Promise<string | undefined>;
  asks: Asks;
  once: Once;
  /** Undefined without the library for it. */
  computer: () => Computer | undefined;
}

export function answerForAgents({ handle, hear }: Calls, of: Agents): void {
  const { tasks, running, project, copies, makers, skills, asks, once, computer } = of;
  handle("start", (task, dir, reads, guest) => {
    const at = dir === "" ? of.home : project(dir);
    if (!fs.existsSync(at)) throw new Error(`no such folder: ${at}`);
    running().start(text(task), at, reads === true, guest === undefined ? "" : text(guest));
  });
  handle("ask", async (task, m) => {
    const reply = await running().ask(text(task), message(m));
    copies.listed(reply.workers);
    return reply;
  });
  handle("stop", (task) => running().stop(text(task)));
  hear("send", (task, m) => {
    const { type } = message(m);
    if (type === "interrupt") {
      // Before the agent has heard of it: from now on nothing is done in any program.
      computer()?.stop(text(task));
      asks.drop(text(task));
    }
    if (type === "prompt") computer()?.goOn(text(task));
    tasks?.send(text(task), message(m));
  });
  handle("commandOutput", (task, id) => of.outputs.read(text(task), text(id)));

  handle("otherAgents", () => makers.list());
  handle("agentStanding", (id) => makers.standing(text(id)));
  handle("signInAgent", (id) => makers.signIn(text(id)));
  handle("signOutAgent", (id) => makers.signOut(text(id)));
  hear("stopSignIn", (id) => makers.stopSigning(text(id)));
  handle("guestTasks", (dir) => of.guests.in(project(dir)));

  handle("skillSources", () => skills.sources());
  handle("findSkills", (source) => skills.find(source, of.askFolder));
  handle("bringSkills", (chosen) => skills.bring(Array.isArray(chosen) ? chosen.map(Number) : []));

  hear("answerAsk", (id, allow, why, chosen) =>
    asks.settle(text(id), { allow: allow === true, ...(why ? { reason: text(why) } : {}), ...(chosen ? { chosen: text(chosen) } : {}) }),
  );
  hear("typeLogin", (id, typed) => asks.settle(text(id), { allow: true, typed: typedLogin(typed) }));
  hear("signInAlone", (id) => asks.settle(text(id), { allow: false, alone: true }));
  hear("lendOnce", (task, ask, page, url) => once.yes(text(task), text(ask), text(page), text(url)));

  handle("showProgram", (task) => computer()?.show(text(task)) ?? false);
  handle("pictureProgram", (task, since, side) => computer()?.picture(text(task), text(since), count(side)) ?? null);
}
