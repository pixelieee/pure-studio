// The agents of other makers on this computer: which there are, how they stand, their sign-in, and a conversation with
// one of them.
import { type OtherAgent, type Standing, troubleOf } from "../../shared/guests.ts";
import type { AgentLine } from "../../shared/protocol.ts";
import { GuestAgent } from "../acp/guest.ts";
import type { Kept } from "../acp/kept.ts";
import type { Start } from "../acp/program.ts";
import type { Agent } from "../agent.ts";
import { standingOf } from "./ask.ts";
import { cleanEnv, type Found, type Machine, programsOf } from "./find.ts";
import type { Maker } from "./records.ts";
import { byCommand, byMethod, byWindow, type Signing } from "./sign-in.ts";

export interface Place {
  machine: Machine;
  /** Where programs are asked that no project has to do with. */
  folder: string;
  /** Of this app. */
  version: string;
  kept: Kept;
  /** Nothing is to come up on the screen. */
  aside: boolean;
}

export class Makers {
  readonly #all: readonly Maker[];
  readonly #place: Place;
  readonly #signing = new Map<string, Signing>();

  constructor(all: readonly Maker[], place: Place) {
    this.#all = all;
    this.#place = place;
  }

  list(): OtherAgent[] {
    return this.#all.map((maker) => {
      const { id, name, page } = maker;
      const { own, speaker } = programsOf(maker, this.#place.machine);
      const lacks = own && !speaker && maker.speaker;
      const { signIn, program } = maker;
      const typed = "asks" in signIn && this.#place.machine.platform !== "win32" && [program.name, ...signIn.args].join(" ");
      return {
        id,
        name,
        page,
        found: !!own,
        ...(lacks && { lacks: { name: lacks.name, page: lacks.page } }),
        ...(typed && { typed }),
      };
    });
  }

  /** Ask it how it stands. It is started for that, twice and for a moment. */
  standing(id: string): Promise<Standing> {
    const maker = this.#maker(id);
    return standingOf(maker, (args) => this.#own(maker, args), this.#place.folder);
  }

  /** Start its own sign-in; ends when that has. */
  async signIn(id: string): Promise<void> {
    const maker = this.#maker(id);
    this.stopSigning(id);
    const { signIn } = maker;
    const { folder, version, aside, machine } = this.#place;
    const signing =
      "method" in signIn
        ? byMethod(this.#speaker(maker), folder, version, signIn.method)
        : signIn.asks && !aside && machine.platform === "win32"
          ? byWindow(maker.name, this.#own(maker, signIn.args), folder)
          : byCommand(this.#own(maker, signIn.args), folder);
    this.#signing.set(id, signing);
    try {
      await signing.done;
    } finally {
      if (this.#signing.get(id) === signing) this.#signing.delete(id);
    }
  }

  stopSigning(id: string): void {
    this.#signing.get(id)?.stop();
    this.#signing.delete(id);
  }

  /** Whoever still signs in when the app goes is left without us. */
  stopAll(): void {
    for (const id of [...this.#signing.keys()]) this.stopSigning(id);
  }

  /** A process of it for a task. */
  begin(id: string, cwd: string, tell: (line: AgentLine) => void, onEnd: (why: string) => void): Agent {
    const maker = this.#maker(id);
    const { name, modes, untitled } = maker;
    return new GuestAgent(
      { id, name, modes, untitled, start: this.#speaker(maker) },
      cwd,
      this.#place.version,
      this.#place.kept,
      tell,
      onEnd,
    );
  }

  #maker(id: string): Maker {
    const maker = this.#all.find((m) => m.id === id);
    if (!maker) throw new Error("no such agent");
    return maker;
  }

  #start(name: string, found: Found | null, args: string[], more: Record<string, string> = {}): Start {
    if (!found) throw new Error(troubleOf(name, "missing"));
    return { command: found.command, args: [...found.args, ...args], env: { ...cleanEnv(this.#place.machine.env), ...more } };
  }

  #own(maker: Maker, args: string[]): Start {
    return this.#start(maker.name, programsOf(maker, this.#place.machine).own, args);
  }

  #speaker(maker: Maker): Start {
    const { own, speaker } = programsOf(maker, this.#place.machine);
    if (!own) throw new Error(troubleOf(maker.name, "missing"));
    // It works with the program that the user has and is signed in to, not with one of its own.
    const finds = maker.speaker && !own.args.length ? { [maker.speaker.finds]: own.command } : {};
    return this.#start(maker.speaker?.name ?? maker.name, speaker, maker.acp, { ...maker.env, ...finds });
  }
}
