// One conversation with the agent of another maker, over the Agent Client Protocol (agentclientprotocol.com, version 1).
// To the window it speaks as pure does: it takes the same requests and tells the same events, so that nothing there has
// to know which agent it is. What it can't do it refuses like an older pure: "unknown type".
import { type Trouble, troubleOf } from "../../shared/guests.ts";
import type { AgentEvent, AgentLine, AgentState, ModelEntry } from "../../shared/protocol.ts";
import type { Agent } from "../agent.ts";
import { asked } from "./calls.ts";
import { about, type Choice, choicesIn, effortOf, effortsOf, type Modes, modeOf, modesOf, nameFor } from "./choices.ts";
import { CODES, Connection, RpcError } from "./connection.ts";
import { type Conversation, type Kept, keyOf } from "./kept.ts";
import { Program, type Start } from "./program.ts";
import { can, fields, items, type Json, words } from "./read.ts";
import { inTurns, over, Story } from "./story.ts";

export interface Who {
  id: string;
  name: string;
  start: Start;
  modes: Modes;
  /** How it calls a conversation that has no title yet, as a pattern. */
  untitled?: string | undefined;
}

const VERSION = 1;
/** Until it answers for the first time, and until it has a session, in ms. Some look a project over first. */
const HELLO = 120_000;
const SESSION = 180_000;
/** For what is only a question about what it has. */
const QUICK = 30_000;

/** Say who we are. */
export const hello = (version: string): Json => ({
  protocolVersion: VERSION,
  // It has files and commands of its own: nothing is done for it here.
  clientCapabilities: {},
  clientInfo: { name: "pure-studio", title: "Pure Studio", version },
});

interface Waiting {
  answer: (outcome: Json) => void;
  once: string | undefined;
  no: string | undefined;
  more: { id: string; name: string }[];
}

interface Message {
  content: string;
  images: { media_type: string; data: string }[];
}

const CANCELLED = { outcome: { outcome: "cancelled" } };
const chose = (optionId: string): Json => ({ outcome: { outcome: "selected", optionId } });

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
  readonly #link: Connection;
  readonly #ready: Promise<void>;
  readonly #story = new Story();
  readonly #asks = new Map<string, Waiting>();
  #has: Json = {};
  /** The agent's name for the conversation, once there is one. */
  #session = "";
  #beginning: Promise<void> | undefined;
  #choices: Choice[] = [];
  #context = { used: 0, size: 0 };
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
      (line) => this.#link.read(line),
      (why) => {
        this.#gone = why || "stopped";
        this.#link.close(this.#gone);
        onEnd(why);
      },
    );
    this.#link = new Connection((line) => this.#program.write(line), {
      request: (method, params) => {
        if (method === "session/request_permission") return this.#permission(fields(params));
        throw new RpcError(CODES.noMethod, `unknown method: ${method}`);
      },
      notice: (method, params) => {
        const { sessionId, update } = fields(params);
        if (method === "session/update" && sessionId === this.#session) this.#update(fields(update));
      },
    });
    this.#ready = this.#hello(version);
    this.#ready.catch(() => {}); // whoever asks for something is told
  }

  async #hello(version: string): Promise<void> {
    const answer = fields(await this.#link.ask("initialize", hello(version), HELLO));
    if (answer.protocolVersion !== VERSION) throw new Error(`${this.#who.name}: another version of the protocol`);
    this.#has = fields(answer.agentCapabilities);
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
    const what: Trouble | null =
      e instanceof RpcError ? (e.code === CODES.signIn ? "signIn" : e.code === CODES.notFound ? "gone" : null) : null;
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
    const answer = fields(await this.#link.ask("session/new", { cwd: this.#cwd, mcpServers: [] }, SESSION));
    const session = words(answer.sessionId);
    if (!session) throw new Error(`${this.#who.name}: no session`);
    await this.#settle(session, answer);
    this.#session = session;
  }

  /** Every conversation begins with asking, also one that did not when it was left. */
  async #settle(session: string, answer: Json): Promise<void> {
    this.#choices = choicesIn(answer) ?? [];
    const ask = nameFor(this.#choices, this.#who.modes, "ask");
    if (ask !== undefined && about(this.#choices, "mode")?.now !== ask) await this.#choose("mode", ask, session);
  }

  async #open(key: string): Promise<Json> {
    const one = this.#kept.of(key);
    if (!one || one.agent !== this.#who.id) throw new Error(troubleOf(this.#who.name, "gone"));
    try {
      await this.#ready;
      if (!can(this.#has.loadSession)) throw new Error(troubleOf(this.#who.name, "reopen"));
      this.#session = one.session;
      this.#again = [];
      const answer = await this.#link.ask("session/load", { sessionId: one.session, cwd: this.#cwd, mcpServers: [] }, SESSION);
      const events = inTurns([...this.#again, ...this.#story.rest()]);
      this.#again = undefined;
      await this.#settle(one.session, fields(answer));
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
    const effort = effortOf(this.#choices);
    const model = about(this.#choices, "model");
    const modelName = model?.values.find((v) => v.value === model.now)?.name;
    const state: AgentState = {
      provider: this.#who.name,
      model: model?.now ?? null,
      ...(effort && { effort }),
      mode: modeOf(this.#choices, this.#who.modes),
      guest: {
        id: this.#who.id,
        name: this.#who.name,
        modes: modesOf(this.#choices, this.#who.modes),
        models: !!model?.values.length,
        ...(modelName && { modelName }),
        pictures: can(fields(this.#has.promptCapabilities).image),
        reopens: can(this.#has.loadSession),
      },
      // Before the first message there is nothing that one could come back to.
      session: known ? keyOf(known) : null,
      title: known?.title ?? "",
      contextWindow: this.#context.size || null,
      stats: { context: this.#context.used },
    };
    return { type: "state", ...state };
  }

  #models(): ModelEntry[] {
    const model = about(this.#choices, "model");
    const efforts = effortsOf(this.#choices);
    // How hard another one can think is only told once it is chosen.
    return (model?.values ?? []).map(({ value, name }) => ({
      provider: this.#who.name,
      id: value,
      name,
      ...(value === model?.now && efforts.length && { efforts }),
    }));
  }

  async #set({ model, effort, mode }: Record<string, unknown>): Promise<Json> {
    try {
      // "<name>/<model>": the model's own name may have a "/" too.
      if (typeof model === "string") await this.#choose("model", model.slice(model.indexOf("/") + 1));
      if (typeof effort === "string" && effortsOf(this.#choices).some((e) => e === effort)) await this.#choose("thought_level", effort);
      if (typeof mode === "string") {
        const name = nameFor(this.#choices, this.#who.modes, mode as AgentState["mode"]);
        if (name === undefined) throw new Error(`${this.#who.name}: no such mode`);
        await this.#choose("mode", name);
      }
    } catch (e) {
      throw this.#trouble(e);
    }
    return this.#state();
  }

  async #choose(what: string, value: string, session = this.#session): Promise<void> {
    const choice = about(this.#choices, what);
    if (!choice || choice.now === value) return;
    if (choice.older) {
      await this.#link.ask("session/set_mode", { sessionId: session, modeId: value }, QUICK);
      this.#choices = this.#choices.map((c) => (c === choice ? { ...c, now: value } : c));
      return;
    }
    const answer = await this.#link.ask("session/set_config_option", { sessionId: session, configId: choice.id, value }, QUICK);
    // One choice may change what there is to choose elsewhere: the answer has all of them.
    this.#choices = choicesIn(answer) ?? this.#choices.map((c) => (c.id === choice.id ? { ...c, now: value } : c));
  }

  #rename(title: string): Json {
    const known = this.#conversation();
    if (known && title) this.#kept.put({ ...known, title, named: true });
    return this.#state();
  }

  /** The title that the agent gave. It may only tell when it is asked for its list. */
  async #name(): Promise<string> {
    const known = this.#conversation();
    if (known && (known.named || this.#hasTitle)) return known.title;
    if (!can(fields(this.#has.sessionCapabilities).list)) throw new Error("no name");
    const { sessions } = fields(await this.#link.ask("session/list", { cwd: this.#cwd }, QUICK));
    const mine = items(sessions).map(fields);
    // It may have told a later one by itself meanwhile.
    if (!this.#hasTitle) this.#titled(words(mine.find((s) => s.sessionId === this.#session)?.title));
    const { title, titled } = { title: this.#conversation()?.title ?? "", titled: this.#hasTitle };
    if (!titled) throw new Error("no name");
    return title;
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

  #news(): void {
    this.#tell({ kind: "reply", type: "state", body: this.#state() });
  }

  #update(update: Json): void {
    switch (update.sessionUpdate) {
      case "current_mode_update":
        this.#choices = this.#choices.map((c) => (c.about === "mode" ? { ...c, now: words(update.currentModeId) } : c));
        this.#news();
        return;
      case "config_option_update":
        this.#choices = choicesIn(update) ?? this.#choices;
        this.#news();
        return;
      case "usage_update":
        this.#context = { used: Number(update.used) || 0, size: Number(update.size) || 0 };
        this.#news();
        return;
      case "session_info_update":
        this.#titled(words(update.title));
        this.#news();
        return;
    }
    if (this.#again) this.#again.push(...this.#story.hear(update, true));
    // What comes after the end of a turn belongs to nothing that the user could see or stop.
    else if (this.#turn) this.#event(...this.#story.hear(update));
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
    const prompt = [
      ...(content ? [{ type: "text", text: content }] : []),
      ...images.map(({ media_type, data }) => ({ type: "image", mimeType: media_type, data })),
    ];
    try {
      const { stopReason } = fields(await this.#link.ask("session/prompt", { sessionId: session, prompt }));
      this.#event(over(words(stopReason)));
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
    if (turn.sent) this.#link.tell("session/cancel", { sessionId: this.#session });
  }

  #refuseAll(): void {
    for (const { answer } of this.#asks.values()) answer(CANCELLED);
    this.#asks.clear();
  }

  #permission({ sessionId, toolCall, options }: Json): Promise<Json> | Json {
    if (sessionId !== this.#session || !this.#turn || this.#turn.stopped) return CANCELLED;
    const update = fields(toolCall);
    if (!words(update.toolCallId)) update.toolCallId = `ask ${this.#asks.size + 1}`;
    const call = words(update.toolCallId);
    this.#event(...this.#story.call(update));
    const all = items(options).flatMap((o) => {
      const { optionId, name, kind } = fields(o);
      return typeof optionId === "string" ? [{ id: optionId, name: words(name) || optionId, kind: words(kind) }] : [];
    });
    const once = all.find((o) => o.kind === "allow_once")?.id;
    const no = (all.find((o) => o.kind === "reject_once") ?? all.find((o) => o.kind === "reject_always"))?.id;
    // Everything else is offered in the second place, in the agent's words: also a kind that is not known here.
    const more = all.filter((o) => o.id !== once && !o.kind.startsWith("reject_")).map(({ id, name }) => ({ id, name }));
    let id = call;
    for (let n = 2; this.#asks.has(id); n++) id = `${call}?${n}`;
    const question = asked(this.#story.of(call)!);
    return new Promise((answer) => {
      this.#asks.set(id, { answer, once, no, more });
      this.#event({ type: "approval_request", id, ...question, ways: { once: once !== undefined, more } });
    });
  }

  /** Nothing but a way that the agent offered and the user chose lets something through. */
  #approve(id: string, allow: boolean, way: string): void {
    const ask = this.#asks.get(id);
    if (!ask) return;
    this.#asks.delete(id);
    const yes = !allow ? undefined : way ? ask.more.find((m) => m.id === way)?.id : ask.once;
    this.#event({ type: "approval", id, allow: yes !== undefined });
    ask.answer(yes !== undefined ? chose(yes) : ask.no !== undefined ? chose(ask.no) : CANCELLED);
  }
}
