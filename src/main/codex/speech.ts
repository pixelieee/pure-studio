// Codex's own protocol, for a conversation with it: `codex app-server`, JSON-RPC over standard input and output, as the
// program itself describes it (`codex app-server generate-ts`). Seen with version 0.177.
import type { Trouble } from "../../shared/guests.ts";
import { about, type Choice } from "../guests/choices.ts";
import { Connection, RpcError } from "../guests/connection.ts";
import { fields, isObject, items, type Json, words } from "../guests/read.ts";
import { HELLO, type Listener, type Picture, QUICK, SESSION, type Setting, type Speech, type Way } from "../guests/speech.ts";
import { bare, planOf, retold, said, thought, toolOf, updateOf } from "./items.ts";

/**
 * What it may do unasked: who is asked when, and what its sandbox lets through. Both are said each time, whatever the
 * user's own settings are; `approvalsReviewer` too, or else another model may answer in the user's place.
 */
const MODES: Record<string, { approvalPolicy: string; sandbox: string; sandboxPolicy: Json }> = {
  "read-only": { approvalPolicy: "untrusted", sandbox: "read-only", sandboxPolicy: { type: "readOnly", networkAccess: false } },
  "full-access": { approvalPolicy: "never", sandbox: "danger-full-access", sandboxPolicy: { type: "dangerFullAccess" } },
};
const REVIEWER = { approvalsReviewer: "user" };

/** The mode that its settings amount to; "" for any that is none of them, as when the user's company forbids one. */
function modeIn({ approvalPolicy, approvalsReviewer, sandbox, sandboxPolicy }: Json): string {
  const { type } = fields(sandbox ?? sandboxPolicy);
  const fits = Object.entries(MODES).find(([, m]) => m.approvalPolicy === approvalPolicy && m.sandboxPolicy.type === type);
  return fits && approvalsReviewer === "user" ? fits[0] : "";
}

/** A turn that failed, with its reason as a word where it gave one. */
class TurnError extends Error {
  readonly what: string;
  constructor(message: string, what: string) {
    super(message);
    this.what = what;
  }
}
const SIGN_IN = "unauthorized";

interface Model {
  id: string;
  name: string;
  efforts: string[];
  effort: string;
}

interface Turn {
  /** "" until it is told. */
  id: string;
  stop: boolean;
  end: (why: string) => void;
  fail: (e: Error) => void;
}

const ONCE: Way = { id: "accept", kind: "once" };
const NO: Way = { id: "decline", kind: "no" };
const SESSION_LONG: Way = { id: "acceptForSession", kind: "more", lasts: "session" };

export class CodexSpeech implements Speech {
  readonly pictures = true;
  readonly reopens = true;
  readonly #at: Setting;
  readonly #to: Listener;
  readonly #link: Connection;
  #thread = "";
  #models: Model[] = [];
  #model = "";
  #effort = "";
  #mode = "read-only";
  /** What the user chose here; the rest is left to Codex's own settings. */
  #own: { model?: string; effort?: string } = {};
  #turn: Turn | undefined;
  /** The calls of servers' tools that run now, by their ids: what a server asks does not say which of them it is about. */
  readonly #running = new Map<string, string>();
  /** Messages that came word by word already. */
  readonly #spoken = new Set<string>();
  context = { used: 0, size: 0 };

  constructor(at: Setting, to: Listener) {
    this.#at = at;
    this.#to = to;
    this.#link = new Connection(at.write, {
      request: (method, params) => this.#asked(method, fields(params)),
      notice: (method, params) => {
        const p = fields(params);
        if (p.threadId === this.#thread) this.#told(method, p);
      },
    });
  }

  get choices(): Choice[] {
    const model = this.#models.find((m) => m.id === this.#model);
    const all = model || !this.#model ? this.#models : [{ id: this.#model, name: this.#model, efforts: [], effort: "" }, ...this.#models];
    const named = (value: string) => ({ value, name: value });
    return [
      { id: "model", about: "model", now: this.#model, values: all.map(({ id, name }) => ({ value: id, name })) },
      { id: "effort", about: "thought_level", now: this.#effort || model?.effort || "", values: (model?.efforts ?? []).map(named) },
      { id: "mode", about: "mode", now: this.#mode, values: Object.keys(MODES).map(named) },
    ];
  }

  read(line: string): void {
    this.#link.read(line);
  }

  close(why: string): void {
    this.#link.close(why);
    this.#turn?.fail(new Error(why));
  }

  async hello(): Promise<void> {
    const clientInfo = { name: "pure-studio", title: "Pure Studio", version: this.#at.version };
    await this.#link.ask("initialize", { clientInfo, capabilities: null }, HELLO);
    this.#link.tell("initialized", {});
  }

  async fresh(): Promise<string> {
    await this.#signedIn();
    await this.#enter(await this.#link.ask("thread/start", { cwd: this.#at.cwd, ...this.#may("sandbox") }, SESSION));
    return this.#thread;
  }

  async load(session: string): Promise<void> {
    const answer = await this.#link.ask("thread/resume", { threadId: session, cwd: this.#at.cwd, ...this.#may("sandbox") }, SESSION);
    for (const turn of items(fields(fields(answer).thread).turns))
      for (const item of items(fields(turn).items)) for (const update of retold(fields(item))) this.#to.hear(update);
    await this.#enter(answer);
  }

  async choose(what: string, value: string): Promise<void> {
    // It goes along with the next message: until then nothing works by it.
    if (!about(this.choices, what)?.values.some((v) => v.value === value)) return;
    if (what === "mode") this.#mode = value;
    if (what === "thought_level") this.#effort = this.#own.effort = value;
    if (what !== "model" || value === this.#model) return;
    this.#model = this.#own.model = value;
    const model = this.#models.find((m) => m.id === value);
    if (model && !model.efforts.includes(this.#effort)) this.#effort = this.#own.effort = model.effort;
  }

  async say(content: string, images: readonly Picture[]): Promise<string> {
    const input = [
      ...(content ? [{ type: "text", text: content, text_elements: [] }] : []),
      ...images.map(({ media_type, data }) => ({ type: "image", url: `data:${media_type};base64,${data}` })),
    ];
    let turn!: Turn;
    const over = new Promise<string>((end, fail) => {
      turn = { id: "", stop: false, end, fail };
    });
    over.catch(() => {}); // it may fail before anybody waits for it
    this.#turn = turn;
    this.#spoken.clear();
    try {
      const { effort, model } = this.#own;
      const more = { ...(model && { model }), ...(effort && { effort }), ...this.#may("sandboxPolicy") };
      const answer = await this.#link.ask("turn/start", { threadId: this.#thread, input, ...more }, SESSION);
      turn.id ||= words(fields(fields(answer).turn).id);
      if (turn.stop) this.#interrupt(turn);
      return await over;
    } finally {
      this.#turn = undefined;
    }
  }

  cancel(): void {
    const turn = this.#turn;
    if (!turn) return;
    turn.stop = true;
    if (turn.id) this.#interrupt(turn);
  }

  /** It gives one only where the user did, elsewhere. */
  async title(): Promise<string> {
    const { thread } = fields(await this.#link.ask("thread/read", { threadId: this.#thread }, QUICK));
    return words(fields(thread).name);
  }

  trouble(e: unknown): Trouble | null {
    if (e instanceof TurnError && e.what === SIGN_IN) return "signIn";
    return e instanceof RpcError && /no rollout found|thread not found/i.test(e.message) ? "gone" : null;
  }

  #interrupt({ id }: Turn): void {
    // Its end is told as that of any turn; one that is over already needs no stopping.
    this.#link.ask("turn/interrupt", { threadId: this.#thread, turnId: id }, QUICK).catch(() => {});
  }

  #may(field: "sandbox" | "sandboxPolicy"): Json {
    const mode = MODES[this.#mode] ?? MODES["read-only"]!;
    return { ...REVIEWER, approvalPolicy: mode.approvalPolicy, [field]: mode[field] };
  }

  /** Of its answer only that there is an account is looked at, not whose. */
  async #signedIn(): Promise<void> {
    const { account, requiresOpenaiAuth } = fields(await this.#link.ask("account/read", { refreshToken: false }, QUICK));
    if (requiresOpenaiAuth === true && !isObject(account)) throw new TurnError("not signed in", SIGN_IN);
  }

  async #enter(answer: unknown): Promise<void> {
    const now = fields(answer);
    const { data } = fields(await this.#link.ask("model/list", { modelProvider: now.modelProvider }, QUICK).catch(() => ({})));
    this.#models = items(data).flatMap((m) => {
      const { model, displayName, supportedReasoningEfforts, defaultReasoningEffort } = fields(m);
      const efforts = items(supportedReasoningEfforts).flatMap((e) => words(fields(e).reasoningEffort) || []);
      const id = words(model);
      return id ? [{ id, name: words(displayName) || id, efforts, effort: words(defaultReasoningEffort) }] : [];
    });
    this.#thread = words(fields(now.thread).id);
    if (!this.#thread) throw new Error(`${this.#at.name}: no session`);
    this.#model = words(now.model);
    this.#effort = words(now.reasoningEffort);
    this.#mode = modeIn(now);
    if (this.#mode !== "read-only") throw new Error(`${this.#at.name}: can not be made to ask here`);
  }

  #told(method: string, p: Json): void {
    const item = fields(p.item);
    const id = words(p.itemId);
    switch (method) {
      case "item/started":
      case "item/completed": {
        const over = method === "item/completed";
        if (over && item.type === "agentMessage" && !this.#spoken.has(words(item.id)) && item.text)
          this.#to.hear(said(words(item.id), words(item.text)));
        const update = updateOf(item, over);
        if (over) this.#running.delete(words(item.id));
        else if (item.type === "mcpToolCall") this.#running.set(words(item.id), toolOf(words(item.server), words(item.tool)));
        if (update) this.#to.hear(update);
        return;
      }
      case "item/agentMessage/delta":
        this.#spoken.add(id);
        this.#to.hear(said(id, words(p.delta)));
        return;
      case "item/reasoning/summaryTextDelta":
        this.#to.hear(thought(`${id} ${p.summaryIndex}`, words(p.delta)));
        return;
      case "turn/plan/updated":
        this.#to.hear(planOf(p.plan));
        return;
      case "thread/tokenUsage/updated": {
        const { last, modelContextWindow } = fields(p.tokenUsage);
        this.context = { used: Number(fields(last).totalTokens) || 0, size: Number(modelContextWindow) || 0 };
        this.#to.news();
        return;
      }
      case "thread/name/updated":
        this.#to.titled(words(p.threadName));
        this.#to.news();
        return;
      case "thread/settings/updated": {
        const now = fields(p.threadSettings);
        this.#model = words(now.model) || this.#model;
        this.#effort = words(now.effort);
        this.#mode = modeIn(now);
        this.#to.news();
        return;
      }
      case "turn/completed":
        this.#ended(fields(p.turn));
        return;
    }
  }

  #ended({ id, status, error }: Json): void {
    const turn = this.#turn;
    if (!turn || (turn.id && turn.id !== id)) return;
    const { message, codexErrorInfo } = fields(error);
    if (status === "failed") turn.fail(new TurnError(words(message) || "failed", words(codexErrorInfo)));
    else turn.end(status === "interrupted" ? "cancelled" : "end_turn");
  }

  /** What it wants to know. Also from a helper of its own, which is a thread beside this one. */
  async #asked(method: string, p: Json): Promise<Json> {
    const id = words(p.itemId);
    const call = { toolCallId: id, title: words(p.reason), status: "pending" };
    switch (method) {
      case "item/commandExecution/requestApproval": {
        const { host } = fields(p.networkApprovalContext);
        const rawInput = { command: bare(words(p.command)), cwd: words(p.cwd), ...(host !== undefined && { host }) };
        // What it would write into the user's own rules for good is not offered.
        const long = items(p.availableDecisions).includes(SESSION_LONG.id);
        return this.#decide({ ...call, kind: "execute", rawInput }, long ? [ONCE, SESSION_LONG, NO] : [ONCE, NO]);
      }
      case "item/fileChange/requestApproval":
        return this.#decide({ ...call, kind: "edit", ...(p.grantRoot ? { rawInput: { folder: p.grantRoot } } : {}) }, [
          ONCE,
          SESSION_LONG,
          NO,
        ]);
      case "item/permissions/requestApproval":
        return this.#more(call, p);
      case "mcpServer/elicitation/request":
        return this.#server(p);
      default:
        throw RpcError.unknown(method);
    }
  }

  async #decide(call: Json, ways: Way[]): Promise<Json> {
    return { decision: (await this.#to.ask(call, ways)) ?? "cancel" };
  }

  /** It wants to be allowed more than its sandbox does, for a while: never "once". */
  async #more(call: Json, { permissions, cwd }: Json): Promise<Json> {
    const { network, fileSystem } = fields(permissions);
    const wants = { ...(isObject(network) && { network }), ...(isObject(fileSystem) && { fileSystem }) };
    const ways: Way[] = [{ id: "turn", kind: "more", lasts: "turn" }, { id: "session", kind: "more", lasts: "session" }, NO];
    const title = call.title || "request_permissions";
    const way = await this.#to.ask({ ...call, title, kind: "other", rawInput: { ...wants, cwd } }, ways);
    return way === "turn" || way === "session" ? { permissions: wants, scope: way } : { permissions: {}, scope: "turn" };
  }

  /** A server asks for something: whether its tool may run, or for words that the user should fill in, which is not done here. */
  async #server({ serverName, message, _meta, requestedSchema, mode }: Json): Promise<Json> {
    const { codex_approval_kind: kind, tool_name, tool_params } = fields(_meta);
    const answer = (action: string): Json => ({ action, content: action === "accept" ? {} : null, _meta: null });
    if (mode === "url" || Object.keys(fields(fields(requestedSchema).properties)).length) return answer("cancel");
    const title = kind === "mcp_tool_call" ? toolOf(words(serverName), words(tool_name)) : words(serverName);
    const toolCallId = [...this.#running].findLast(([, tool]) => tool === title)?.[0];
    const call = {
      toolCallId,
      kind: "other",
      title,
      status: "pending",
      rawInput: { ...fields(tool_params), ...(tool_name ? {} : { message }) },
    };
    return answer((await this.#to.ask(call, [ONCE, NO])) ?? "cancel");
  }
}
