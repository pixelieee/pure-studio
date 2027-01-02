// The running tasks: one process each, their lines handed on in batches so a fast reply costs one message per frame.
import type { TaskNews } from "../../shared/bridge.ts";
import type { AgentLine } from "../../shared/protocol.ts";
import type { Given } from "../browser/access.ts";
import type { Agent } from "./agent.ts";
import { readerOf, withFlag } from "./launch.ts";
import { AgentProcess, type Launch } from "./process.ts";

const FRAME = 16;

/** The turn of a task's agent has ended with this line. Those that it had help from end with it. */
export const isOver = (line: AgentLine): boolean =>
  line.kind === "event" && line.agent === "agent" && (line.event.type === "done" || line.event.type === "failure");

/** Starts the agent of another maker, by its id. Throws when that is not there. */
export type Guests = (guest: string, cwd: string, onLine: (line: AgentLine) => void, onEnd: (why: string) => void) => Agent;

export class Tasks {
  private readonly running = new Map<string, Agent>();
  private readonly folders = new Map<string, string>();
  private news = new Map<string, TaskNews>();
  private timer: NodeJS.Timeout | undefined;
  /** Why processes ended by themselves, for what is still sent to them. */
  private readonly gone = new Map<string, string>();
  private readonly launch: Launch;
  private readonly publish: (news: TaskNews[]) => void;
  private readonly give: (task: string) => Given | null;
  private readonly guests: Guests;

  /** `give`: the tools of this app for the process of a task. */
  constructor(launch: Launch, publish: (news: TaskNews[]) => void, give: (task: string) => Given | null, guests: Guests) {
    this.launch = launch;
    this.publish = publish;
    this.give = give;
    this.guests = guests;
  }

  /** `reads`: it can only read. `guest`: the agent of another maker does it, by its id. */
  start(task: string, cwd: string, reads: boolean, guest = ""): void {
    if (this.running.has(task)) return;
    if (reads && guest) throw new Error("only pure can be held to reading");
    const given = reads || guest ? null : this.give(task);
    const onLine = (line: AgentLine) => this.add(task, line);
    const onEnd = (why: string) => {
      given?.end();
      if (this.running.get(task) === p) this.running.delete(task);
      if (why) this.gone.set(task, why);
      this.add(task, undefined, why);
    };
    const p: Agent = guest
      ? this.guests(guest, cwd, onLine, onEnd)
      : new AgentProcess(reads ? readerOf(this.launch) : given ? withFlag(this.launch, given.flag) : this.launch, cwd, onLine, onEnd);
    this.running.set(task, p);
    this.folders.set(task, cwd);
  }

  /** Where its agent works, or has worked. */
  folderOf(task: string): string {
    const cwd = this.folders.get(task);
    if (cwd === undefined) throw new Error("stopped");
    return cwd;
  }

  /** A task that is given a message without a process would wait for ever: it is told that there is none. */
  send(task: string, message: Record<string, unknown>): void {
    const p = this.running.get(task);
    if (p) p.send(message);
    else if (message.type === "prompt") this.add(task, undefined, this.gone.get(task) ?? "pure is not running");
  }

  ask(task: string, message: Record<string, unknown>): Promise<Record<string, unknown>> {
    const p = this.running.get(task);
    return p ? p.ask(message) : Promise.reject(new Error("stopped"));
  }

  async stop(task: string): Promise<void> {
    await this.running.get(task)?.stop();
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.running.values()].map((p) => p.stop()));
  }

  private add(task: string, line: AgentLine | undefined, ended?: string): void {
    const n = this.news.get(task) ?? { task, lines: [] };
    if (line) n.lines.push(line);
    if (ended !== undefined) n.ended = ended;
    this.news.set(task, n);
    // Told late, an end could be taken for that of the process which the task has been given since.
    if (ended !== undefined) this.handOn();
    else this.timer ??= setTimeout(() => this.handOn(), FRAME);
  }

  private handOn(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const batch = [...this.news.values()];
    this.news = new Map();
    this.publish(batch);
  }
}
