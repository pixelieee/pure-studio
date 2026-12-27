// JSON-RPC 2.0 the way the Agent Client Protocol uses it: one message per line, and requests go both ways. It knows no
// method and starts nothing; what the other side sent is unchecked here.

/** Codes of the protocol that somebody has to know. */
export const CODES = { signIn: -32000, notFound: -32002, noMethod: -32601, broken: -32603 } as const;

export class RpcError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

/** Our side of the talk. `request` throws an RpcError for what it can't do. */
export interface Side {
  request(method: string, params: unknown): unknown;
  notice(method: string, params: unknown): void;
}

interface Waiting {
  resolve: (result: unknown) => void;
  reject: (e: Error) => void;
  timer: NodeJS.Timeout | undefined;
}

export class Connection {
  readonly #write: (line: string) => void;
  readonly #side: Side;
  readonly #waiting = new Map<number, Waiting>();
  #next = 1;
  /** Why nothing is asked any more; undefined while it is open. */
  #closed: string | undefined;

  constructor(write: (line: string) => void, side: Side) {
    this.#write = write;
    this.#side = side;
  }

  /** `within`: ms after which it counts as unanswered. Without that it may take as long as the user does. */
  ask(method: string, params: unknown, within?: number): Promise<unknown> {
    if (this.#closed !== undefined) return Promise.reject(new Error(this.#closed));
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      const late = () => {
        this.#waiting.delete(id);
        reject(new Error(`no answer to ${method}`));
      };
      this.#waiting.set(id, { resolve, reject, timer: within ? setTimeout(late, within) : undefined });
      this.#send({ id, method, params });
    });
  }

  tell(method: string, params: unknown): void {
    if (this.#closed === undefined) this.#send({ method, params });
  }

  /** One line of the other side. What is no message is passed over: some programs print other things too. */
  read(line: string): void {
    let m: unknown;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (typeof m !== "object" || m === null) return;
    const { id, method, params, result, error } = m as Record<string, unknown>;
    if (typeof method === "string") {
      if (id === undefined || id === null) this.#side.notice(method, params);
      else void this.#answer(id, method, params);
      return;
    }
    const waiting = typeof id === "number" ? this.#waiting.get(id) : undefined;
    if (!waiting) return;
    this.#waiting.delete(id as number);
    clearTimeout(waiting.timer);
    if (typeof error === "object" && error !== null) {
      const { code, message } = error as Record<string, unknown>;
      waiting.reject(new RpcError(Number(code) || CODES.broken, String(message ?? "failed")));
    } else waiting.resolve(result);
  }

  /** The other side is gone: whoever waits for it is told why. */
  close(why: string): void {
    this.#closed ??= why;
    for (const w of this.#waiting.values()) {
      clearTimeout(w.timer);
      w.reject(new Error(why));
    }
    this.#waiting.clear();
  }

  async #answer(id: unknown, method: string, params: unknown): Promise<void> {
    try {
      const result = await this.#side.request(method, params);
      this.#send({ id, result });
    } catch (e) {
      const { code, message } = e instanceof RpcError ? e : { code: CODES.broken, message: e instanceof Error ? e.message : "failed" };
      this.#send({ id, error: { code, message } });
    }
  }

  #send(message: Record<string, unknown>): void {
    if (this.#closed === undefined) this.#write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  }
}
