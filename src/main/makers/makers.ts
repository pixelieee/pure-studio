// The agents of other makers on this computer: which there are, how they stand, their sign-in, and a conversation with
// one of them.
import { type OtherAgent, type Standing, troubleOf } from "../../shared/guests.ts";
import type { AgentLine } from "../../shared/protocol.ts";
import { AcpSpeech } from "../acp/speech.ts";
import type { Agent } from "../agent.ts";
import { CodexSpeech } from "../codex/speech.ts";
import { GuestAgent } from "../guests/guest.ts";
import type { Kept } from "../guests/kept.ts";
import type { Start } from "../guests/program.ts";
import type { Speak } from "../guests/speech.ts";
import { standingOf } from "./ask.ts";
import { cleanEnv, type Found, findProgram, type Machine } from "./find.ts";
import type { Maker, Protocol } from "./records.ts";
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

const SPEAK: Record<Protocol, Speak> = {
  acp: (at, to) => new AcpSpeech(at, to),
  codex: (at, to) => new CodexSpeech(at, to),
};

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
      const { signIn, program } = maker;
      const typed = "asks" in signIn && this.#place.machine.platform !== "win32" && [program.name, ...signIn.args].join(" ");
      return {
        id,
        name,
        page,
        found: !!this.#find(maker),
        ...(typed && { typed }),
      };
    });
  }

  /** Ask it how it stands. It is started for that, twice and for a moment. */
  standing(id: string): Promise<Standing> {
    const maker = this.#maker(id);
    return standingOf(maker, (args) => this.#start(maker, args), this.#place.folder);
  }

  /** Start its own sign-in; ends when that has. */
  async signIn(id: string): Promise<void> {
    const maker = this.#maker(id);
    this.stopSigning(id);
    const { signIn } = maker;
    const { folder, version, aside, machine } = this.#place;
    const signing =
      "method" in signIn
        ? byMethod(this.#start(maker, maker.talk.args, maker.env), folder, version, signIn.method)
        : signIn.asks && !aside && machine.platform === "win32"
          ? byWindow(maker.name, this.#start(maker, signIn.args), folder)
          : byCommand(this.#start(maker, signIn.args), folder);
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
    const { name, modes, rules, untitled } = maker;
    return new GuestAgent(
      { id, name, modes, rules, untitled, start: this.#start(maker, maker.talk.args, maker.env), speak: SPEAK[maker.talk.protocol] },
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

  #find(maker: Maker): Found | null {
    return findProgram(maker.program, this.#place.machine, maker.places);
  }

  #start(maker: Maker, args: string[], more: Record<string, string> = {}): Start {
    const found = this.#find(maker);
    if (!found) throw new Error(troubleOf(maker.name, "missing"));
    return { command: found.command, args: [...found.args, ...args], env: { ...cleanEnv(this.#place.machine.env), ...more } };
  }
}
