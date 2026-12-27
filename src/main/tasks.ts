// The running tasks: one process each, their lines handed on in batches so a fast reply costs one message per frame.
import type { TaskNews } from "../shared/bridge.ts";
import type { AgentLine } from "../shared/protocol.ts";
import { readerOf } from "./agent-launch.ts";
import { AgentProcess, type Launch } from "./agent-process.ts";

const FRAME = 16;

export class Tasks {
  private readonly running = new Map<string, AgentProcess>();
  private news = new Map<string, TaskNews>();
  private timer: NodeJS.Timeout | undefined;
  /** Why processes ended by themselves, for what is still sent to them. */
  private readonly gone = new Map<string, string>();
  private readonly launch: Launch;
  private readonly publish: (news: TaskNews[]) => void;

  constructor(launch: Launch, publish: (news: TaskNews[]) => void) {
    this.launch = launch;
    this.publish = publish;
  }

  /** `reads`: it can only read. */
  start(task: string, cwd: string, reads: boolean): void {
    if (this.running.has(task)) return;
    const p = new AgentProcess(
      reads ? readerOf(this.launch) : this.launch,
      cwd,
      (line) => this.add(task, line),
      (why) => {
        if (this.running.get(task) === p) this.running.delete(task);
        if (why) this.gone.set(task, why);
        this.add(task, undefined, why);
      },
    );
    this.running.set(task, p);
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
