// The Agent Client Protocol (agentclientprotocol.com, version 1), for a conversation with the agent of another maker.
import type { Trouble } from "../../shared/guests.ts";
import { about, type Choice } from "../guests/choices.ts";
import { Connection, RpcError } from "../guests/connection.ts";
import { can, fields, items, type Json, words } from "../guests/read.ts";
import { HELLO, type Listener, type Picture, QUICK, SESSION, type Setting, type Speech, type Way } from "../guests/speech.ts";
import { choicesIn } from "./options.ts";

const VERSION = 1;
/** Codes that the protocol gives a meaning of its own. */
const CODES = { signIn: -32000, notFound: -32002 } as const;

/** Say who we are. */
export const hello = (version: string): Json => ({
  protocolVersion: VERSION,
  // It has files and commands of its own: nothing is done for it here.
  clientCapabilities: {},
  clientInfo: { name: "pure-studio", title: "Pure Studio", version },
});

/**
 * Some take a message that begins with "/" for a command of theirs: they drop it when they have none of that name, and
 * one that they have may run programs unasked. This app offers no such commands, so that it is always meant as words. A
 * mark that nobody sees, U+2060, keeps it one.
 */
const MARK = "\u2060";
const asWords = (content: string): string => (content.trimStart().startsWith("/") ? MARK + content : content);
/** What the user said, when it is told again. */
function unmarked(update: Json): Json {
  const content = fields(update.content);
  const text = words(content.text);
  return text.startsWith(MARK) ? { ...update, content: { ...content, text: text.slice(MARK.length) } } : update;
}

const CANCELLED = { outcome: { outcome: "cancelled" } };

/** The ways that it offers, in its words. The first of the refusals is enough. */
function waysIn(options: unknown): Way[] {
  const all = items(options).flatMap((o) => {
    const { optionId, name, kind } = fields(o);
    return typeof optionId === "string" ? [{ id: optionId, name: words(name) || optionId, kind: words(kind) }] : [];
  });
  const once = all.find((o) => o.kind === "allow_once")?.id;
  const no = (all.find((o) => o.kind === "reject_once") ?? all.find((o) => o.kind === "reject_always"))?.id;
  return all.flatMap(({ id, name, kind }): Way[] =>
    id === once
      ? [{ id, name, kind: "once" }]
      : id === no
        ? [{ id, name, kind: "no" }]
        : kind.startsWith("reject_")
          ? []
          : [{ id, name, kind: "more" }],
  );
}

export class AcpSpeech implements Speech {
  readonly #at: Setting;
  readonly #to: Listener;
  readonly #link: Connection;
  #has: Json = {};
  #session = "";
  choices: Choice[] = [];
  context = { used: 0, size: 0 };

  constructor(at: Setting, to: Listener) {
    this.#at = at;
    this.#to = to;
    this.#link = new Connection(at.write, {
      request: (method, params) => {
        if (method === "session/request_permission") return this.#permission(fields(params));
        throw RpcError.unknown(method);
      },
      notice: (method, params) => {
        const { sessionId, update } = fields(params);
        if (method === "session/update" && sessionId === this.#session) this.#update(fields(update));
      },
    });
  }

  get pictures(): boolean {
    return can(fields(this.#has.promptCapabilities).image);
  }

  get reopens(): boolean {
    return can(this.#has.loadSession);
  }

  read(line: string): void {
    this.#link.read(line);
  }

  close(why: string): void {
    this.#link.close(why);
  }

  async hello(): Promise<void> {
    const answer = fields(await this.#link.ask("initialize", hello(this.#at.version), HELLO));
    if (answer.protocolVersion !== VERSION) throw new Error(`${this.#at.name}: another version of the protocol`);
    this.#has = fields(answer.agentCapabilities);
  }

  async fresh(): Promise<string> {
    const answer = fields(await this.#link.ask("session/new", { cwd: this.#at.cwd, mcpServers: [] }, SESSION));
    this.#session = words(answer.sessionId);
    if (!this.#session) throw new Error(`${this.#at.name}: no session`);
    this.choices = choicesIn(answer) ?? [];
    return this.#session;
  }

  async load(session: string): Promise<void> {
    this.#session = session;
    const answer = await this.#link.ask("session/load", { sessionId: session, cwd: this.#at.cwd, mcpServers: [] }, SESSION);
    this.choices = choicesIn(answer) ?? [];
  }

  async choose(what: string, value: string): Promise<void> {
    const choice = about(this.choices, what);
    if (!choice || choice.now === value) return;
    const sessionId = this.#session;
    const chosen = () => this.choices.map((c) => (c.id === choice.id ? { ...c, now: value } : c));
    if (choice.older) {
      await this.#link.ask("session/set_mode", { sessionId, modeId: value }, QUICK);
      this.choices = chosen();
      return;
    }
    const answer = await this.#link.ask("session/set_config_option", { sessionId, configId: choice.id, value }, QUICK);
    // One choice may change what there is to choose elsewhere: the answer has all of them.
    this.choices = choicesIn(answer) ?? chosen();
  }

  async say(content: string, images: readonly Picture[]): Promise<string> {
    const prompt = [
      ...(content ? [{ type: "text", text: asWords(content) }] : []),
      ...images.map(({ media_type, data }) => ({ type: "image", mimeType: media_type, data })),
    ];
    return words(fields(await this.#link.ask("session/prompt", { sessionId: this.#session, prompt })).stopReason);
  }

  cancel(): void {
    this.#link.tell("session/cancel", { sessionId: this.#session });
  }

  /** It may only tell when it is asked for its list. */
  async title(): Promise<string> {
    if (!can(fields(this.#has.sessionCapabilities).list)) throw new Error("no name");
    const { sessions } = fields(await this.#link.ask("session/list", { cwd: this.#at.cwd }, QUICK));
    const mine = items(sessions).map(fields);
    return words(mine.find((s) => s.sessionId === this.#session)?.title);
  }

  trouble(e: unknown): Trouble | null {
    if (!(e instanceof RpcError)) return null;
    return e.code === CODES.signIn ? "signIn" : e.code === CODES.notFound ? "gone" : null;
  }

  #update(update: Json): void {
    switch (update.sessionUpdate) {
      case "current_mode_update":
        this.choices = this.choices.map((c) => (c.about === "mode" ? { ...c, now: words(update.currentModeId) } : c));
        break;
      case "config_option_update":
        this.choices = choicesIn(update) ?? this.choices;
        break;
      case "usage_update":
        this.context = { used: Number(update.used) || 0, size: Number(update.size) || 0 };
        break;
      case "session_info_update":
        this.#to.titled(words(update.title));
        break;
      default:
        this.#to.hear(update.sessionUpdate === "user_message_chunk" ? unmarked(update) : update);
        return;
    }
    this.#to.news();
  }

  async #permission({ sessionId, toolCall, options }: Json): Promise<Json> {
    if (sessionId !== this.#session) return CANCELLED;
    const optionId = await this.#to.ask(fields(toolCall), waysIn(options));
    return optionId === undefined ? CANCELLED : { outcome: { outcome: "selected", optionId } };
  }
}
