// One conversation with the agent of another maker, whatever protocol that speaks. To the window it speaks as pure does:
// it takes the same requests and tells the same events, so that nothing there has to know which agent it is. What it
// can't do it refuses like an older pure: "unknown type".
import { troubleOf } from "../../shared/guests.ts";
import type { AgentEvent, AgentLine, AgentState, ModelEntry } from "../../shared/protocol.ts";
import type { Agent } from "../agent/agent.ts";
import { asked } from "./calls.ts";
import { about, effortOf, effortsOf, type Modes, modeOf, modesOf, nameFor } from "./choices.ts";
import { type Conversation, type Kept, keyOf } from "./kept.ts";
import { Program, type Start } from "./program.ts";
import { items, type Json, words } from "./read.ts";
import type { Picture, Speak, Speech, Way } from "./speech.ts";
import { inTurns, over, Story } from "./story.ts";

export interface Who {
  id: string;
  name: string;
  start: Start;
  /** The protocol that it speaks. */
  speak: Speak;
  modes: Modes;
  /** It has rules of its own for what needs no question, and can't be told to leave them aside. */
  rules?: boolean | undefined;
  /** How it calls a conversation that has no title yet, as a pattern. */
  untitled?: string | undefined;
}

interface Waiting {
  answer: (way: string | undefined) => void;
  ways: readonly Way[];
  /** The call that it is about, and the question as the window knows it. */
  call: string;
  told: string;
}

interface Message {
  content: string;
  images: Picture[];
}

/** What a conversation is called until it has a title: what the user said first, without what they quoted. */
const titleFrom = (text: string): string =>
  text
    .split("\n")
    .filter((l) => !l.startsWith(">"))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

export class GuestAgent implements Agent {
  readonly #who: Who;
  readonly #cwd: string;
  readonly #kept: Kept;
  readonly #tell: (line: AgentLine) => void;
  readonly #program: Program;
  readonly #speech: Speech;
  readonly #ready: Promise<void>;
  readonly #story = new Story();
  readonly #asks = new Map<string, Waiting>();
  /** The agent's name for the conversation, once there is one. */
  #session = "";
  #beginning: Promise<void> | undefined;
  /** Set while a conversation from before is told again. */
  #again: AgentEvent[] | undefined;
  readonly #queue: Message[] = [];
  /** `stopped`: the user does not want this turn any more. */
  #turn: { stopped: boolean; sent: boolean } | undefined;
  /** Why there is no program any more; undefined while there is. */
  #gone: string | undefined;

  constructor(who: Who, cwd: string, version: string, kept: Kept, tell: (line: AgentLine) => void, onEnd: (why: string) => void) {
    this.#who = who;
    this.#cwd = cwd;
    this.#kept = kept;
    this.#tell = tell;
    this.#program = new Program(
      who.start,
      cwd,
      (line) => this.#speech.read(line),
      (why) => {
        this.#gone = why || "stopped";
        this.#speech.close(this.#gone);
        onEnd(why);
      },
    );
    this.#speech = who.speak(
      { name: who.name, cwd, version, write: (line) => this.#program.write(line) },
      {
        hear: (update) => {
          if (this.#again) this.#again.push(...this.#story.hear(update, true));
          // What comes after the end of a turn belongs to nothing that the user could see or stop.
          else if (this.#turn) {
            this.#event(...this.#story.hear(update));
            this.#askMore(words(update.toolCallId));
          }
        },
        news: () => this.#tell({ kind: "reply", type: "state", body: this.#state() }),
        titled: (title) => this.#titled(title),
        ask: (call, ways) => this.#ask(call, ways),
      },
    );
    this.#ready = this.#speech.hello();
    this.#ready.catch(() => {}); // whoever asks for something is told
  }

  send(message: Record<string, unknown>): void {
    switch (message.type) {
      case "prompt":
        this.#queue.push({ content: words(message.content), images: items(message.images) as Message["images"] });
        if (!this.#turn) void this.#work();
        return;
      case "interrupt":
        this.#interrupt();
        return;
      case "approve":
        this.#approve(words(message.id), message.allow === true, words(message.way));
        return;
    }
  }

  async ask(message: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (this.#gone !== undefined) throw new Error(this.#gone);
    switch (message.type) {
      case "state":
        await this.#begin();
        return this.#state();
      case "set":
        await this.#begin();
        return this.#set(message);
      case "models":
        await this.#begin();
        return { type: "models", models: this.#models() };
      case "open":
        return this.#open(words(message.id));
      case "rename":
        return this.#rename(words(message.title));
      case "name":
        return { type: "name", title: await this.#name() };
      default:
        throw new Error(`unknown type: ${message.type}`);
    }
  }

  async stop(): Promise<void> {
    await this.#program.stop();
  }

  /** What the user can do something about is told in words that the window knows. */
  #trouble(e: unknown): Error {
    const what = this.#speech.trouble(e);
    return what ? new Error(troubleOf(this.#who.name, what)) : e instanceof Error ? e : new Error(String(e));
  }

  /** Make sure that there is a conversation. After a failure, such as without a sign-in, the next one tries again. */
  #begin(): Promise<void> {
    if (this.#session) return Promise.resolve();
    this.#beginning ??= this.#newSession().catch((e) => {
      this.#beginning = undefined;
      throw this.#trouble(e);
    });
    return this.#beginning;
  }

  async #newSession(): Promise<void> {
    await this.#ready;
    const session = await this.#speech.fresh();
    await this.#settle();
    this.#session = session;
  }

  /** Every conversation begins with asking, also one that did not when it was left. One that can't ask does not begin. */
  async #settle(): Promise<void> {
    const ask = nameFor(this.#speech.choices, this.#who.modes, "ask");
    if (ask !== undefined) await this.#speech.choose("mode", ask);
    if (modeOf(this.#speech.choices, this.#who.modes) !== "ask") throw new Error(troubleOf(this.#who.name, "asks"));
  }

  async #open(key: string): Promise<Json> {
    const one = this.#kept.of(key);
    if (!one || one.agent !== this.#who.id) throw new Error(troubleOf(this.#who.name, "gone"));
    try {
      await this.#ready;
      if (!this.#speech.reopens) throw new Error(troubleOf(this.#who.name, "reopen"));
      this.#session = one.session;
      this.#again = [];
      await this.#speech.load(one.session);
      const events = inTurns([...this.#again, ...this.#story.rest()]);
      this.#again = undefined;
      await this.#settle();
      return { type: "opened", state: this.#state(), events };
    } catch (e) {
      this.#session = "";
      this.#again = undefined;
      throw this.#trouble(e);
    }
  }

  #conversation(): Conversation | undefined {
    return this.#session ? this.#kept.of(keyOf({ agent: this.#who.id, session: this.#session })) : undefined;
  }

  #state(): Json {
    const known = this.#conversation();
    const { choices, context, pictures, reopens } = this.#speech;
    const effort = effortOf(choices);
    const model = about(choices, "model");
    const modelName = model?.values.find((v) => v.value === model.now)?.name;
    const state: AgentState = {
      provider: this.#who.name,
      model: model?.now ?? null,
      ...(effort && { effort }),
      mode: modeOf(choices, this.#who.modes),
      guest: {
        id: this.#who.id,
        name: this.#who.name,
        modes: modesOf(choices, this.#who.modes),
        rules: !!this.#who.rules,
        models: !!model?.values.length,
        ...(modelName && { modelName }),
        pictures,
        reopens,
      },
      // Before the first message there is nothing that one could come back to.
      session: known ? keyOf(known) : null,
      title: known?.title ?? "",
      contextWindow: context.size || null,
      stats: { context: context.used },
    };
    return { type: "state", ...state };
  }

  #models(): ModelEntry[] {
    const { choices } = this.#speech;
    const model = about(choices, "model");
    const efforts = effortsOf(choices);
    // How hard another one can think is only told once it is chosen.
    return (model?.values ?? []).map(({ value, name }) => ({
      provider: this.#who.name,
      id: value,
      name,
      ...(value === model?.now && efforts.length && { efforts }),
    }));
  }

  async #set({ model, effort, mode }: Record<string, unknown>): Promise<Json> {
    const speech = this.#speech;
    try {
      // "<name>/<model>": the model's own name may have a "/" too.
      if (typeof model === "string") await speech.choose("model", model.slice(model.indexOf("/") + 1));
      if (typeof effort === "string" && effortsOf(speech.choices).some((e) => e === effort)) await speech.choose("thought_level", effort);
      if (typeof mode === "string") {
        const name = nameFor(speech.choices, this.#who.modes, mode as AgentState["mode"]);
        if (name === undefined) throw new Error(`${this.#who.name}: no such mode`);
        await speech.choose("mode", name);
      }
    } catch (e) {
      throw this.#trouble(e);
    }
    return this.#state();
  }

  #rename(title: string): Json {
    const known = this.#conversation();
    if (known && title) this.#kept.put({ ...known, title, named: true });
    return this.#state();
  }

  async #name(): Promise<string> {
    const known = this.#conversation();
    if (known && (known.named || this.#hasTitle)) return known.title;
    const title = await this.#speech.title();
    // It may have told a later one by itself meanwhile.
    if (!this.#hasTitle) this.#titled(title);
    const { now, titled } = { now: this.#conversation()?.title ?? "", titled: this.#hasTitle };
    if (!titled) throw new Error("no name");
    return now;
  }

  /** Whether the title is one that the agent gave. */
  #hasTitle = false;

  #titled(title: string): void {
    const known = this.#conversation();
    const { untitled } = this.#who;
    if (!title.trim() || !known || known.named || (untitled && new RegExp(untitled).test(title))) return;
    this.#hasTitle = true;
    this.#kept.put({ ...known, title: title.trim().slice(0, 200) });
  }

  #event(...events: AgentEvent[]): void {
    for (const event of events) this.#tell({ kind: "event", agent: "agent", time: Date.now(), event });
  }

  /** One turn after the other, as long as there is something to say. */
  async #work(): Promise<void> {
    for (let next = this.#queue.shift(); next; next = this.#queue.shift()) {
      const turn = { stopped: false, sent: false };
      this.#turn = turn;
      try {
        await this.#begin();
      } catch (e) {
        this.#turn = undefined;
        // It never got the message, which so can go out again.
        if (this.#gone === undefined) this.#tell({ kind: "reply", type: "error", body: { message: this.#trouble(e).message } });
        continue;
      }
      await this.#say(next, turn);
      this.#turn = undefined;
    }
  }

  async #say({ content, images }: Message, turn: { stopped: boolean; sent: boolean }): Promise<void> {
    this.#story.begin();
    const session = this.#session;
    const known = this.#conversation() ?? { agent: this.#who.id, session, cwd: this.#cwd, title: titleFrom(content) || "…", updated: 0 };
    this.#kept.put({ ...known, updated: Date.now() });
    const pictures = images.map(({ media_type, data }) => ({ type: "image", source: { type: "base64", media_type, data } }));
    this.#event({ type: "user", content: pictures.length ? [{ type: "text", text: content }, ...pictures] : content });
    if (turn.stopped) {
      this.#event(over("cancelled"));
      return;
    }
    turn.sent = true;
    try {
      this.#event(over(await this.#speech.say(content, images)));
    } catch (e) {
      // When the program itself has ended, that is told.
      if (this.#gone === undefined) this.#event(turn.stopped ? over("cancelled") : { type: "failure", message: this.#trouble(e).message });
    }
    this.#refuseAll();
    const now = this.#conversation();
    if (now) this.#kept.put({ ...now, updated: Date.now() });
  }

  /** Who asks to stop a second time does not want to wait for the agent: its program is ended. */
  #interrupt(): void {
    const turn = this.#turn;
    if (!turn) return;
    if (turn.stopped && turn.sent) return void this.stop();
    turn.stopped = true;
    this.#refuseAll();
    if (turn.sent) this.#speech.cancel();
  }

  #refuseAll(): void {
    for (const { answer } of this.#asks.values()) answer(undefined);
    this.#asks.clear();
  }

  #ask(update: Json, ways: readonly Way[]): Promise<string | undefined> {
    if (!this.#turn || this.#turn.stopped) return Promise.resolve(undefined);
    const call = words(update.toolCallId) || `ask ${this.#asks.size + 1}`;
    this.#event(...this.#story.call({ ...update, toolCallId: call }));
    let id = call;
    for (let n = 2; this.#asks.has(id); n++) id = `${call}?${n}`;
    return new Promise((answer) => {
      this.#asks.set(id, { answer, ways, call, told: "" });
      this.#askMore(call);
    });
  }

  /** Some say only after they have asked what the call was given: the question that is open then says it too. */
  #askMore(call: string): void {
    for (const [id, ask] of this.#asks) {
      if (ask.call !== call) continue;
      const question = asked(this.#story.of(call)!, this.#cwd);
      const told = JSON.stringify(question);
      if (told === ask.told) continue;
      ask.told = told;
      // Everything that is not a plain yes for this once is offered in the second place.
      const more = ask.ways.filter((w) => w.kind === "more").map(({ kind: _, ...way }) => way);
      this.#event({ type: "approval_request", id, ...question, ways: { once: ask.ways.some((w) => w.kind === "once"), more } });
    }
  }

  /** Nothing but a way that the agent offered and the user chose lets something through. */
  #approve(id: string, allow: boolean, chosen: string): void {
    const ask = this.#asks.get(id);
    if (!ask) return;
    this.#asks.delete(id);
    const way = (kind: Way["kind"], name = "") => ask.ways.find((w) => w.kind === kind && (!name || w.id === name))?.id;
    const yes = !allow ? undefined : chosen ? way("more", chosen) : way("once");
    this.#event({ type: "approval", id, allow: yes !== undefined });
    ask.answer(yes ?? way("no"));
  }
}
