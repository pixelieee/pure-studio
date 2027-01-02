// Opens the built app with a data folder of its own and drives it through Chromium's debugging port.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import electron from "electron";
import { clean } from "./clean.mjs";

/** Chromium's debugging protocol with one page. */
async function talkTo(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const waiting = new Map();
  // A page that has ended gives no more answers.
  ws.addEventListener("close", () => {
    for (const answer of waiting.values()) answer({ result: { exceptionDetails: { exception: { description: "the page has ended" } } } });
  });
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  });
  const call = (method, params = {}) =>
    new Promise((r) => {
      waiting.set(++id, r);
      // Over a frame that has just come Chromium may never answer to what the mouse does. What comes next arrives.
      if (method === "Input.dispatchMouseEvent") setTimeout(r, 2000).unref();
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const { result } = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? "failed in the page");
    return result.result.value;
  };
  return { ws, call, run };
}

/**
 * `motion`: leave the animations on, for a test about them; the others do not wait for any.
 * `inspect`: let the main process be asked too, with `main`.
 * `program`: an app that is packed, in place of the one in dist; without `agent` it runs its own.
 * `args`: more switches for Chromium. `data`: the folder that an earlier window left behind, with its settings.
 */
export async function openApp({ agent, settings = {}, env = {}, motion = false, inspect = false, data, args = [], program }) {
  // Electron would tell this in a box on the user's screen and wait there.
  if (!program && !fs.existsSync("dist/main.js")) throw new Error("no dist/main.js: build first");
  if (!data) {
    data = fs.mkdtempSync(path.join(os.tmpdir(), "studio-"));
    fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify(settings));
  }
  const { ELECTRON_RUN_AS_NODE: _, ...outer } = process.env;
  const child = spawn(
    program ?? electron,
    [
      ...(inspect ? ["--inspect=0"] : []),
      ...(program ? [] : ["."]),
      "--remote-debugging-port=0",
      ...(motion ? ["--force-prefers-no-reduced-motion"] : ["--force-prefers-reduced-motion"]),
      "--disable-features=CalculateNativeWinOcclusion",
      ...args,
    ],
    {
      // The agents of other makers that are installed here are left alone, and so are their skills.
      env: {
        ...outer,
        PURE_STUDIO_MAKERS: "[]",
        PURE_STUDIO_HOME: data,
        ...env,
        PURE_STUDIO_DATA: data,
        PURE_STUDIO_AGENT: agent,
        PURE_STUDIO_ASIDE: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  const base = await new Promise((resolve, reject) => {
    child.stdout.setEncoding("utf8").on("data", (d) => {
      log += d;
    });
    child.stderr.setEncoding("utf8").on("data", (d) => {
      log += d;
      const m = /DevTools listening on ws:\/\/([^/]+)/.exec(log);
      if (m) resolve(`http://${m[1]}`);
    });
    child.on("exit", (code) => reject(new Error(`the app ended with ${code}: ${log}`)));
  });
  const until = async (what, f) => {
    // The machines of the checks may stand still for a while.
    const end = Date.now() + (process.env.CI ? 45_000 : 15_000);
    for (;;) {
      const v = await f();
      if (v) return v;
      if (Date.now() > end) throw new Error(`timed out: ${what}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  };
  const page = await until("a page", async () =>
    (await (await fetch(`${base}/json`)).json()).find((t) => t.type === "page" && t.url.endsWith("index.html")),
  );
  const { call, run, ws } = await talkTo(page);
  // The page keeps the keyboard, whichever window of the machine is in front.
  await call("Emulation.setFocusEmulationEnabled", { enabled: true });
  // The address is there before the page is: wait until our script has drawn something.
  await until("the app", () => run("!!document.querySelector('#root > *')"));
  const has = (selector, text = "") =>
    run(`[...document.querySelectorAll(${JSON.stringify(selector)})].some(e => e.textContent.includes(${JSON.stringify(text)}))`);
  /** Waits, and when that was in vain says what was on the page instead. */
  const onPage = (what, f) =>
    until(what, f).catch(async (e) => {
      const page = await run("[document.activeElement?.tagName, document.querySelector('#root').innerText.slice(0, 900)].join(' | ')");
      throw new Error(`${e.message}\non the page: ${page}`);
    });
  let main;
  const app = {
    run,
    call,
    pid: child.pid,
    /** Resolves when the app has ended. */
    ended: new Promise((r) => child.once("exit", r)),
    /** What the app has said so far where a log would be kept. */
    log: () => log,
    until,
    /** The value of an expression in the main process. */
    main: async (expression) => {
      main ??= await talkTo({
        webSocketDebuggerUrl: await until("the main process", () => /Debugger listening on (ws:\S+)/.exec(log)?.[1]),
      });
      return main.run(expression);
    },
    /** Ask the main process nothing more: at its end it waits for whoever still listens to it. */
    leave: () => main?.ws.close(),
    /** What a web page in the pane can be asked, by a part of its address: it is another page than the window's. */
    page: async (part) => {
      const target = await until(`the page ${part}`, async () =>
        (await (await fetch(`${base}/json`)).json()).find((t) => t.url.includes(part) && !t.url.endsWith("index.html")),
      );
      return talkTo(target);
    },
    /** The addresses of the web pages that have a process now. */
    pages: async () => (await (await fetch(`${base}/json`)).json()).map((t) => t.url).filter((url) => url.startsWith("http")),
    see: (selector, text) => onPage(`${selector} "${text ?? ""}"`, () => has(selector, text)),
    /** What the page says of `expression` becomes `expected`: the agent's lines arrive one by one. */
    is: async (expression, expected) => {
      let got;
      const same = async () => {
        try {
          got = await run(expression);
        } catch (e) {
          // What it looks at may not be there yet; a page that has ended brings nothing more.
          if (e.message === "the page has ended") throw e;
          got = e.message;
        }
        return isDeepStrictEqual(got, expected);
      };
      await until("", same).catch(() => assert.deepEqual(got, expected, expression));
    },
    gone: (selector, text) => until(`no ${selector}`, async () => !(await has(selector, text))),
    /**
     * A click with the mouse, as a user makes it: scroll there, point at the middle, and press once it stands still under
     * the pointer with nothing on top. What a press brings, such as the focus or a menu that closes, comes with it.
     */
    click: async (selector, text = "") => {
      const middle = `new Promise((r) => requestAnimationFrame(() => {
        const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)}));
        e?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        const { x, y, width, height } = e?.getBoundingClientRect() ?? {};
        const at = [x + width / 2, y + height / 2];
        r(width && height && e.contains(document.elementFromPoint(...at)) ? at : null);
      }))`;
      const mouse = (type, [x, y], button = "left") => call("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 });
      let at = null;
      await onPage(`${selector} "${text}" to click`, async () => {
        const before = at;
        at = await run(middle);
        if (!at) return false;
        if (isDeepStrictEqual(at, before)) return true;
        await mouse("mouseMoved", at, "none");
        return false;
      });
      await mouse("mousePressed", at);
      await mouse("mouseReleased", at);
    },
    /** Bring a tab of the pane to the front, opening it when it is not there. */
    tab: async (name) => {
      if (await has(".tab", name)) return app.click(".tab [role=tab]", name);
      if (await has(".tab")) await app.click(".top > .round:has(+ .menu)");
      await app.click(".top .menu:popover-open .opener, .begins .opener", name);
    },
    type: async (text) => {
      await run("document.querySelector('textarea').focus()");
      await call("Input.insertText", { text });
    },
    key: async (key, modifiers = 0) => {
      const code = key === "Enter" ? 13 : key === "Escape" ? 27 : key === "Tab" ? 9 : key.toUpperCase().charCodeAt(0);
      const extra = key === "Enter" && !modifiers ? { text: "\r" } : {};
      await call("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code, modifiers, ...extra });
      await call("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code, modifiers });
    },
    shot: async (file) => {
      const { result } = await call("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(file, Buffer.from(result.data, "base64"));
    },
    data,
    /** Close the window as a user would, and wait until the app is gone. `keep`: another one will use its folder. */
    close: async (keep = false) => {
      if (child.exitCode === null) {
        app.leave();
        const exit = new Promise((r) => child.once("exit", r));
        void run("window.close()").catch(() => {});
        await exit;
        ws.close();
      }
      if (!keep) clean(data);
    },
    settings: () => JSON.parse(fs.readFileSync(path.join(data, "settings.json"), "utf8")),
  };
  return app;
}
