// The agents of other makers on this computer: which there are, how they stand, their sign-in, and a conversation with
// one of them.
import { type OtherAgent, type Standing, troubleOf } from "../../shared/guests.ts";
import type { AgentLine } from "../../shared/protocol.ts";
import { AcpSpeech } from "../acp/speech.ts";
import type { Agent } from "../agent/agent.ts";
import { CodexSpeech } from "../codex/speech.ts";
import { GuestAgent } from "../guests/guest.ts";
import type { Kept } from "../guests/kept.ts";
import type { Start } from "../guests/program.ts";
import type { Speak } from "../guests/speech.ts";
import { standingOf } from "./ask.ts";
import { cleanEnv, type Found, findProgram, type Machine } from "./find.ts";
import type { Maker, Protocol } from "./records.ts";
import { byCommand, byMethod, byWindow, outByCommand, type Signing } from "./sign-in.ts";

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
      const { signIn, signOut, program } = maker;
      const byHand = (way: object, args: string[] = []) =>
        "asks" in way && this.#place.machine.platform !== "win32" && [program.name, ...args].join(" ");
      const typed = "args" in signIn && byHand(signIn, signIn.args);
      const typedOut = byHand(signOut, signOut.args);
      return {
        id,
        name,
        page,
        found: !!this.#find(maker),
        ...(typed && { typed }),
        ...(typedOut && { typedOut }),
      };
    });
  }

  /** Ask it how it stands. It is started for that, twice and for a moment. */
  standing(id: string): Promise<Standing> {
    const maker = this.#maker(id);
    return standingOf(maker, (args) => this.#start(maker, args), this.#place.folder);
  }

  /** Start its own sign-in; ends when that has. */
  signIn(id: string): Promise<void> {
    const maker = this.#maker(id);
    const { signIn } = maker;
    const { folder, version } = this.#place;
    return this.#until(id, () =>
      "method" in signIn
        ? byMethod(this.#start(maker, maker.talk.args, maker.env), folder, version, signIn.method)
        : signIn.asks && this.#shows()
          ? byWindow(maker.name, this.#start(maker, signIn.args), folder)
          : byCommand(this.#start(maker, signIn.args), folder),
    );
  }

  /** Have it sign out, which counts for all that use this program; ends when that is over. */
  signOut(id: string): Promise<void> {
    const maker = this.#maker(id);
    const { signOut } = maker;
    const { folder } = this.#place;
    return this.#until(id, () => {
      const start = this.#start(maker, signOut.args);
      return signOut.asks && this.#shows() ? byWindow(maker.name, start, folder) : outByCommand(start, folder);
    });
  }

  /** Whether a command that asks can get a window of its own. */
  #shows(): boolean {
    return !this.#place.aside && this.#place.machine.platform === "win32";
  }

  /** One at a time of each maker: the one before is stopped. */
  async #until(id: string, begin: () => Signing): Promise<void> {
    this.stopSigning(id);
    const signing = begin();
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
