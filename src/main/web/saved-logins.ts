// The logins that the user has saved for agents to fill in: a site, a name and a password each. They are in one file of
// the app's own, encrypted as a whole with the system's own store, and in this process while it runs. The window hears of
// sites and names; a password comes from it once, to be saved, and never goes back.
import fs from "node:fs";
import { loginSiteOf } from "../../shared/address.ts";
import type { SavedLogin } from "../../shared/bridge.ts";
import type { TypedLogin } from "../../shared/own-asks.ts";
import { type Given, isFindable, type TakesOut, takesOut } from "../browser/taken-out.ts";
import { swapIn } from "../system/swap-in.ts";

/** Encrypts for this user of this computer. */
export interface Sealer {
  /** Whether it really does: without a store of the system there is nothing that keeps a key. */
  can(): Promise<boolean>;
  seal(text: string): Promise<Buffer>;
  open(sealed: Buffer): Promise<string>;
}
interface Login extends SavedLogin {
  password: string;
  /** It was filled in once, so a page may show it at any time. */
  given?: true;
}

const LONGEST = 1000;

/** From anything that the window may send. */
export function typedLogin(v: unknown): TypedLogin {
  const said: Partial<Record<keyof TypedLogin, unknown>> = { ...(v as object | null) };
  const part = (one: unknown) => (typeof one === "string" ? one.slice(0, LONGEST) : "");
  return { name: part(said.name).trim(), password: part(said.password), code: part(said.code).trim(), keep: said.keep === true };
}

/** From anything that a file may hold. */
function checkLogins(v: unknown): Login[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((one: Partial<Record<keyof Login, unknown>> | null) => ({ ...one }))
    .filter(
      (one) =>
        typeof one.site === "string" &&
        loginSiteOf(one.site) === one.site &&
        typeof one.name === "string" &&
        typeof one.password === "string",
    )
    .map(({ site, name, password, given }) => ({ site, name, password, ...(given === true && { given }) }) as Login);
}

export class Logins {
  private readonly file: string;
  private readonly sealer: Sealer;
  private all: Login[] = [];
  /** What was filled in while the app runs, also of a login that is gone by now. */
  private readonly given = new Map<string, Given>();
  private takes: TakesOut = takesOut([]);
  private loaded: Promise<void> | undefined;
  private unread = false;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(file: string, sealer: Sealer) {
    this.file = file;
    this.sealer = sealer;
  }

  /** Read the file, once. Nothing goes to a model before that. */
  load(): Promise<void> {
    this.loaded ??= this.read();
    return this.loaded;
  }

  private async read(): Promise<void> {
    if (!fs.existsSync(this.file)) return;
    try {
      this.all = checkLogins(JSON.parse(await this.sealer.open(fs.readFileSync(this.file))));
    } catch {
      this.unread = true;
    }
    this.learn(this.all.filter((l) => l.given));
  }

  async list(): Promise<{ can: boolean; logins: SavedLogin[] }> {
    await this.load();
    return { can: await this.sealer.can(), logins: this.all.map(({ site, name }) => ({ site, name })) };
  }

  /** Save one, in place of the one of this name there. */
  async save(site: string, name: string, password: string): Promise<void> {
    if (loginSiteOf(site) !== site) throw new Error("expected a site");
    if (!name || !isFindable(password) || name.length > LONGEST || password.length > LONGEST) throw new Error("expected a login");
    await this.change((all) => [...all.filter((l) => !(l.site === site && l.name === name)), { site, name, password }]);
  }

  async drop(site: string, name: string): Promise<void> {
    await this.change((all) => all.filter((l) => !(l.site === site && l.name === name)));
  }

  /** The names that are saved for exactly this site. */
  async namesAt(site: string): Promise<string[]> {
    await this.load();
    return this.all.filter((l) => l.site === site).map((l) => l.name);
  }

  /** One of them, to be filled in now. From here on nothing with its password in it goes to a model. */
  async take(site: string, name: string): Promise<Given | null> {
    await this.load();
    const one = this.all.find((l) => l.site === site && l.name === name);
    if (!one) return null;
    this.learn([one]);
    // Also after the next start, if that can be written; else it is as before the first time.
    if (!one.given) await this.change((all) => all.map((l) => (l === one ? { ...l, given: true } : l))).catch(() => {});
    return { name, password: one.password };
  }

  /** One that the user typed for a page, to be filled in now. It is not saved, and hidden as the others while the app runs. */
  gives({ name, password }: Given): void {
    this.learn([{ name, password }]);
  }

  /** What takes the passwords that were filled in out of a text. */
  get hides(): TakesOut {
    return this.takes;
  }

  private learn(logins: readonly Given[]): void {
    for (const { name, password } of logins) this.given.set(`${name}\n${password}`, { name, password });
    this.takes = takesOut([...this.given.values()]);
  }

  /** One change after the other. What can't be written is not there either. */
  private change(f: (all: Login[]) => Login[]): Promise<void> {
    const mine = this.turn.then(async () => {
      await this.load();
      if (!(await this.sealer.can())) throw new Error("nothing on this computer keeps passwords encrypted");
      const next = f(this.all);
      const sealed = await this.sealer.seal(JSON.stringify(next));
      fs.writeFileSync(`${this.file}.new`, sealed, { mode: 0o600 });
      // It may be read again another day, as when the system's store was locked.
      if (this.unread) fs.renameSync(this.file, `${this.file}.old`);
      this.unread = false;
      await swapIn(this.file);
      this.all = next;
    });
    this.turn = mine.catch(() => {});
    return mine;
  }
}
