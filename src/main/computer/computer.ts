// The user's desktop programs in the hands of an agent: which task uses them, what it may do there, and what the window
// is told of it. The library works in the background; what can't be done that way it refuses, and nothing here takes
// the screen, the pointer or the keyboard.
import fs from "node:fs";
import path from "node:path";
import type { ComputerNews, ComputerNow, ComputerPicture } from "../../shared/computer.ts";
import type { Asks } from "../agent/own-asks.ts";
import type { Content, Runs } from "../browser/server.ts";
import { Grants } from "./grants.ts";
import type { Hand, HandEvent, HandTools, Library, Question, UsedWindow } from "./library.ts";
import { isOdd, ruleOf } from "./rules.ts";
import { ALLOW, onlyLooks } from "./tools.ts";

/** So long after its last use, in ms, a program is no longer shown as being used. */
const IDLE = 60_000;

const PLAN = "Only a plan is made now: programs can be looked at, and nothing is opened or done in them.";
const STOPPED = "The user has stopped this. Nothing more is done until they write again.";
const TAKEN = "Another task uses the user's programs now. Go on with something else, or try again later.";
const REFUSED = "Not allowed: the user has said no to this program. Do not try it in another way; ask them what they want instead.";
const UNANSWERED = "The user did not answer, so nothing was done.";
const PATH = "Give the full path of the program, an .exe file that is there.";

export interface Host {
  library: Library;
  asks: Asks;
  tell(news: ComputerNews): void;
  /** Whether the task only makes a plan now, as its agent says. */
  plans(task: string): Promise<boolean>;
  /** A data URL, or undefined where the system has none. */
  icon(program: string): Promise<string | undefined>;
  /** The program that this app runs in. */
  own: string;
}

/** What there is of a task that uses programs. */
interface Desk {
  task: string;
  /** Absent before its first call, and once its process is gone. */
  held?: { hand: Hand; tools: HandTools };
  grants: Grants;
  /** What is added to the result of the call that runs, for the agent. */
  notes: string[];
  now?: ComputerNow | undefined;
  /** The window that `now` is about. */
  window?: string | undefined;
  idle?: NodeJS.Timeout;
}

export class Computer {
  private readonly host: Host;
  private readonly desks = new Map<string, Desk>();
  /** The one task that uses programs in its turn. */
  private holder: string | undefined;
  /** The tasks that the user has stopped, and not written to since. */
  private readonly stopped = new Set<string>();

  constructor(host: Host) {
    this.host = host;
  }

  begin =
    (task: string): Runs =>
    async (tool, input, signal) => {
      if (this.stopped.has(task)) throw new Error(STOPPED);
      const desk = this.deskOf(task);
      const { hand, tools } = this.handOf(desk);
      if (tool !== "computer_windows") this.hold(task);
      const plans = !onlyLooks(tool) && (await this.host.plans(task));
      if (tool === "computer_act" && plans) throw new Error(PLAN);
      if (tool === "computer_open") await this.allow(desk, hand, input.program, plans, signal);
      const answer = await tools.call(tool, input, signal);
      const text = [answer?.text ?? "", ...desk.notes.splice(0)].join("\n");
      if (!answer || answer.isError) throw new Error(text);
      const content: Content[] = [{ type: "text", text }];
      return answer.image ? [...content, { type: "image", data: answer.image, mimeType: "image/png" }] : content;
    };

  /** The user stops the task: nothing is sent to any program after this, also when a call of it comes late. */
  stop(task: string): void {
    this.stopped.add(task);
    this.desks.get(task)?.held?.hand.stop();
  }

  /** The user writes to the task. */
  goOn(task: string): void {
    if (this.stopped.delete(task)) this.desks.get(task)?.held?.hand.resume();
  }

  /** The turn of a task has ended. `gone`: its process too. */
  over(task: string, gone: boolean): void {
    const desk = this.desks.get(task);
    if (!desk) return;
    desk.grants.turnOver();
    this.put(desk, undefined);
    if (this.holder === task) this.holder = undefined;
    if (gone) {
      desk.held?.hand.close();
      delete desk.held;
    }
  }

  /** Bring the window that a task uses to the front. The user's click, never the agent. False when it did not come. */
  async show(task: string): Promise<boolean> {
    const { held, window } = this.desks.get(task) ?? {};
    return !!window && !!held && held.hand.show(window).catch(() => false);
  }

  /**
   * What the window that a task uses looks like. "same": as in the picture with the stamp `since`. Null: it gives none,
   * as one that is minimised, or keeps itself out of pictures.
   */
  async picture(task: string, since: string | undefined, maxSide: number): Promise<ComputerPicture | "same" | null> {
    const { held, window } = this.desks.get(task) ?? {};
    if (!held || !window) return null;
    // The stamp is one of that window, and the task may have gone on to another.
    const mine = `${window} `;
    const old = since?.startsWith(mine) && { since: since.slice(mine.length) };
    const seen = await held.hand.picture(window, { ...old, maxSide }).catch(() => null);
    if (seen === null) return null;
    return seen ? { url: `data:image/jpeg;base64,${seen.jpeg}`, width: seen.width, height: seen.height, stamp: mine + seen.stamp } : "same";
  }

  close(): void {
    for (const { task } of this.desks.values()) this.over(task, true);
  }

  private hold(task: string): void {
    if (this.holder && this.holder !== task) throw new Error(TAKEN);
    this.holder = task;
  }

  private deskOf(task: string): Desk {
    const there = this.desks.get(task);
    if (there) return there;
    const desk: Desk = { task, grants: new Grants(), notes: [] };
    this.desks.set(task, desk);
    return desk;
  }

  private handOf(desk: Desk): { hand: Hand; tools: HandTools } {
    if (desk.held) return desk.held;
    const { library } = this.host;
    const hand = library.createHand({
      permissions: () => desk.grants.now(),
      ask: (question, signal) => this.step(desk, question, signal),
      tell: (event) => this.heard(desk, event),
    });
    desk.held = { hand, tools: library.createTools(hand, ALLOW) };
    return desk.held;
  }

  /** Ask about a program, unless that was answered. Throws what the agent is told when it may not be used. */
  private async allow(desk: Desk, hand: Hand, program: unknown, plans: boolean, signal: AbortSignal): Promise<void> {
    const { library, own } = this.host;
    if (typeof program !== "string" || !path.win32.isAbsolute(program)) throw new Error(PATH);
    const key = library.programKey(program);
    const open = (await hand.windows()).find(({ info }) => library.programKey(info.program) === key)?.info;
    if (!open && plans) throw new Error(PLAN);
    if (!open && !(/\.exe$/i.test(program) && fs.existsSync(program))) throw new Error(PATH);
    const rule = ruleOf(library, program, own);
    if (rule.level === "never")
      throw new Error(`Not allowed: ${rule.why}. No program of this kind is ever used; do not try it in another way.`);
    // From here to the question nothing is waited for, so that another call finds either the question or its answer.
    const icon = await this.host.icon(program);
    if (rule.level === "look") desk.notes.push(rule.why);
    if (desk.grants.now().has(key)) return;
    if (desk.grants.isRefused(key)) throw new Error(REFUSED);
    const reach = rule.level === "act" && rule.reach;
    const answer = await this.host.asks.ask(
      desk.task,
      {
        kind: "program",
        program,
        ...(open?.name && { name: open.name }),
        ...(icon && { icon }),
        looks: rule.level === "look",
        ...(reach && { reach }),
        ...(rule.warning && { warning: rule.warning }),
        odd: isOdd(program, process.env),
      },
      signal,
      key,
    );
    if (answer?.allow) return desk.grants.allow(key, rule.level);
    desk.notes.length = 0;
    if (!answer) throw new Error(UNANSWERED);
    desk.grants.refuse(key);
    throw new Error(answer.reason ? `${REFUSED} They said: ${answer.reason}` : REFUSED);
  }

  private async step(desk: Desk, { program, name, window, does, receiver, fields }: Question, signal: AbortSignal): Promise<boolean> {
    const icon = await this.host.icon(program);
    const about = {
      kind: "step" as const,
      program,
      ...(name && { name }),
      ...(icon && { icon }),
      window,
      does,
      ...(receiver && { receiver }),
      fields,
    };
    const answer = await this.host.asks.ask(desk.task, about, signal);
    if (answer?.reason) desk.notes.push(`The user said: ${answer.reason}`);
    return !!answer?.allow;
  }

  private heard(desk: Desk, event: HandEvent): void {
    // What was still under way when the turn ended is not shown any more.
    if (this.holder !== desk.task) return;
    switch (event.type) {
      case "stopped":
        this.put(desk, undefined);
        break;
      case "started":
        this.use(desk, { ref: "", title: "", program: event.program });
        break;
      case "looked":
        this.use(desk, event.window);
        break;
      case "begins": {
        const { at } = event;
        this.use(desk, event.window, at && { x: at.x / at.width, y: at.y / at.height, wide: at.width / at.height });
        break;
      }
      case "ended": {
        const { refusal, window } = event.record;
        const rule = refusal === "not_allowed" && window && ruleOf(this.host.library, window.program, this.host.own);
        if (rule && rule.level === "look") desk.notes.push(rule.why);
      }
    }
  }

  private use(desk: Desk, { ref, title, program, name }: UsedWindow, at?: ComputerNow["at"]): void {
    desk.grants.used(this.host.library.programKey(program));
    const same = desk.now?.program === program ? desk.now : undefined;
    desk.window = ref;
    this.put(desk, { ...same, program, ...(name && { name }), title, ...(at && { at }) });
    if (same) return;
    void this.host.icon(program).then((icon) => {
      if (icon && desk.now?.program === program) this.put(desk, { ...desk.now, icon });
    });
  }

  private put(desk: Desk, now: ComputerNow | undefined): void {
    clearTimeout(desk.idle);
    if (now) desk.idle = setTimeout(() => this.put(desk, undefined), IDLE).unref();
    else if (!desk.now) return;
    desk.now = now;
    if (!now) desk.window = undefined;
    this.host.tell({ task: desk.task, now: now ?? null });
  }
}
