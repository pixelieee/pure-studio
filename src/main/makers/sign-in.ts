// Starts the sign-in of a maker's own program. The program opens the browser and keeps what comes of it; here only its
// end is seen.
import { type ChildProcess, spawn } from "node:child_process";
import { hello } from "../acp/speech.ts";
import { Connection, RpcError } from "../guests/connection.ts";
import { kill, Program, type Start } from "../guests/program.ts";
import { fields, items } from "../guests/read.ts";
import { run } from "./ask.ts";

/** A sign-in that is under way. */
export interface Signing {
  /** Rejects with what the program said against it. That it ended does not mean that somebody signed in. */
  done: Promise<void>;
  stop: () => void;
}

/** By a method of the protocol, for as long as the user takes. */
export function byMethod(start: Start, cwd: string, version: string, method: string): Signing {
  const program = new Program(
    start,
    cwd,
    (line) => link.read(line),
    (why) => link.close(why || "stopped"),
  );
  const link: Connection = new Connection((line) => program.write(line), {
    request: (name) => {
      throw RpcError.unknown(name);
    },
    notice: () => {},
  });
  const sign = async () => {
    const { authMethods } = fields(await link.ask("initialize", hello(version)));
    if (!items(authMethods).some((m) => fields(m).id === method)) throw new Error("its way to sign in has changed");
    await link.ask("authenticate", { methodId: method });
  };
  return { done: sign().finally(() => program.stop()), stop: () => void program.stop() };
}

/** By a command that opens the browser and waits for it. */
export function byCommand(start: Start, cwd: string): Signing {
  let child: ChildProcess | undefined;
  const done = run(start, cwd, 0, (c) => {
    child = c;
  });
  return { done: done.then(() => {}), stop: () => child && kill(child) };
}

/** By a command that ends by itself. What it prints may name the account and is not passed on. */
export function outByCommand(start: Start, cwd: string): Signing {
  let child: ChildProcess | undefined;
  const done = run(start, cwd, undefined, (c) => {
    child = c;
  });
  return {
    done: done.then(({ code }) => {
      if (code !== 0) throw new Error(code === null ? "did not sign out" : `did not sign out (exit code ${code})`);
    }),
    stop: () => child && kill(child),
  };
}

/** The arguments of cmd.exe that give a program a window of its own and wait until that is closed. */
export function inWindow(title: string, { command, args }: Start): string {
  // `start` takes what is in the first quotes for the title. Nothing here is from the user or an agent.
  return `/d /s /c "start "${title}" /wait "${command}" ${args.join(" ")}"`;
}

/** By a command that asks its questions in a terminal. Only on Windows is there a window that every computer has. */
export function byWindow(title: string, start: Start, cwd: string): Signing {
  const child = spawn(process.env.ComSpec || "cmd.exe", [inWindow(title, start)], {
    cwd,
    env: start.env,
    stdio: "ignore",
    windowsHide: true,
    windowsVerbatimArguments: true,
  });
  const done = new Promise<void>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", () => resolve());
  });
  return { done, stop: () => kill(child) };
}
