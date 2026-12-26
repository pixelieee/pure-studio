// The running tasks: one process each, their lines handed on in batches so a fast reply costs one message per frame.
import type { TaskNews } from "../shared/bridge.ts";
import type { AgentLine } from "../shared/protocol.ts";
import { AgentProcess, type Launch } from "./agent-process.ts";

const FRAME = 16;

export class Tasks {
  private readonly running = new Map<string, AgentProcess>();
  private news = new Map<string, TaskNews>();
  private timer: NodeJS.Timeout | undefined;
  private readonly launch: Launch;
  private readonly publish: (news: TaskNews[]) => void;

  constructor(launch: Launch, publish: (news: TaskNews[]) => void) {
    this.launch = launch;
    this.publish = publish;
  }

  start(task: string, cwd: string): void {
    if (this.running.has(task)) return;
    const p = new AgentProcess(
      this.launch,
      cwd,
      (line) => this.add(task, line),
      (why) => {
        if (this.running.get(task) === p) this.running.delete(task);
        this.add(task, undefined, why);
      },
    );
    this.running.set(task, p);
  }

  send(task: string, message: Record<string, unknown>): void {
    this.running.get(task)?.send(message);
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
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      const batch = [...this.news.values()];
      this.news = new Map();
      this.publish(batch);
    }, FRAME);
  }
}
