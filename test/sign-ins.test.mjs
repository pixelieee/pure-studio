// Bringing sign-ins from another browser: what files and Firefox say, and that the pages get what was chosen, only that.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { cookiesIn } from "../src/main/web/cookie-file.ts";
import { closed, sources } from "../src/main/web/other-browsers.ts";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const LATER = Math.floor(Date.now() / 1000) + 90_000;
const line = (...parts) => parts.join("\t");

test("a cookies.txt: hosts and those below them, cookies hidden from scripts, and lines that are none", () => {
  const text = [
    "# Netscape HTTP Cookie File",
    line(".shop.test", "TRUE", "/", "TRUE", LATER, "id", "a=b"),
    line("#HttpOnly_www.shop.test", "FALSE", "/cart", "FALSE", "0", "own", "1"),
    "nothing of the kind",
    line("no host", "FALSE", "/", "FALSE", "0", "x", "1"),
    "",
  ].join("\r\n");
  assert.deepEqual(cookiesIn(text), [
    { name: "id", value: "a=b", host: "shop.test", wide: true, path: "/", secure: true, httpOnly: false, until: LATER },
    { name: "own", value: "1", host: "www.shop.test", wide: false, path: "/cart", secure: false, httpOnly: true },
  ]);
});

test("a list in JSON, as extensions write it; anything else holds no cookies", () => {
  const list = [
    {
      domain: ".shop.test",
      hostOnly: false,
      name: "id",
      value: "1",
      path: "/",
      secure: true,
      sameSite: "no_restriction",
      expirationDate: LATER,
    },
    { domain: "shop.test", hostOnly: true, name: "own", value: "2", session: true, httpOnly: true, sameSite: "Lax", expirationDate: 5 },
    { domain: 3, name: "bad", value: "" },
    null,
  ];
  const [first, second, ...rest] = cookiesIn(JSON.stringify({ cookies: list }));
  assert.deepEqual([first.host, first.wide, first.sameSite, first.until], ["shop.test", true, "no_restriction", LATER]);
  assert.deepEqual([second.wide, second.sameSite, second.until, second.httpOnly], [false, "lax", undefined, true]);
  assert.equal(rest.length, 0);
  assert.deepEqual(cookiesIn("[{"), []);
  assert.deepEqual(cookiesIn('{"cookies": 1}'), []);
  assert.deepEqual(cookiesIn("just a text"), []);
});

/** A Firefox of the test, for the platform it runs on. */
async function firefox(rows) {
  const { DatabaseSync } = await import("node:sqlite");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-fox-"));
  const env = process.platform === "win32" ? { APPDATA: root } : { HOME: root };
  const home = path.join(
    root,
    { win32: "Mozilla/Firefox", darwin: "Library/Application Support/Firefox" }[process.platform] ?? ".mozilla/firefox",
  );
  fs.mkdirSync(path.join(home, "Profiles", "one"), { recursive: true });
  fs.writeFileSync(
    path.join(home, "profiles.ini"),
    "[Install1]\nDefault=Profiles/one\n\n[Profile0]\nName=mine\nIsRelative=1\nPath=Profiles/one\n\n[Profile1]\nName=empty\nIsRelative=1\nPath=Profiles/two\n",
  );
  const db = new DatabaseSync(path.join(home, "Profiles", "one", "cookies.sqlite"));
  db.exec(
    "CREATE TABLE moz_cookies (id INTEGER PRIMARY KEY, originAttributes TEXT, name TEXT, value TEXT, host TEXT, path TEXT, expiry INTEGER, isSecure INTEGER, isHttpOnly INTEGER, sameSite INTEGER)",
  );
  const add = db.prepare(
    "INSERT INTO moz_cookies (originAttributes, name, value, host, path, expiry, isSecure, isHttpOnly, sameSite) VALUES (?, ?, ?, ?, '/', ?, 0, ?, ?)",
  );
  for (const row of rows) add.run(...row);
  db.close();
  // Beside it a browser that keeps its cookies to itself: only the program, which is never started.
  const chrome =
    { win32: "Google/Chrome/Application/chrome.exe", darwin: "Applications/Google Chrome.app" }[process.platform] ?? "google-chrome";
  fs.mkdirSync(path.dirname(path.join(root, chrome)), { recursive: true });
  fs.writeFileSync(path.join(root, chrome), "");
  if (process.platform === "win32") env.LOCALAPPDATA = root;
  else env.PATH = `${root}${path.delimiter}${process.env.PATH}`;
  return { root, env };
}

test("browsers are found by themselves, on every system; those that keep their cookies are only named", async () => {
  const fox = await firefox([]);
  const around = { platform: process.platform, env: fox.env, home: fox.root, exists: fs.existsSync };
  assert.deepEqual(
    sources(around).map((s) => s.name),
    ["Firefox"],
  );
  assert.ok(closed(around).includes("Chrome"));
  clean(fox.root);
  const has = (...files) => ({ exists: (file) => files.includes(file), home: "/home/me" });
  assert.deepEqual(closed({ platform: "darwin", env: {}, ...has("/Applications/Safari.app", "/home/me/Applications/Brave Browser.app") }), [
    "Brave",
    "Safari",
  ]);
  assert.deepEqual(closed({ platform: "linux", env: { PATH: "/usr/bin" }, ...has("/usr/bin/microsoft-edge-stable") }), ["Edge"]);
  const files = "C:\\Programs";
  assert.deepEqual(
    closed({ platform: "win32", env: { ProgramFiles: files }, ...has(`${files}\\Google\\Chrome\\Application\\chrome.exe`) }),
    ["Chrome"],
  );
});

let kept;
const server = http.createServer((q, a) => {
  if (q.url === "/who") kept = q.headers.cookie ?? "";
  a.setHeader("content-type", "text/html");
  a.end(`<title>Page ${q.url}</title>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
after(() => {
  server.closeAllConnections();
  server.close();
});

test("the sites that are chosen are signed in to, and no other; the window never sees a cookie", async () => {
  const fox = await firefox([
    ["", "sid", "fox-1", "localhost", LATER * 1000, 1, 1],
    ["^userContextId=2", "sid", "of-a-container", "localhost", LATER * 1000, 1, 1],
    ["", "old", "gone", "localhost", 1000, 0, 0],
    ["", "a", "1", ".shop.test", LATER, 0, 0],
    ["", "b", "2", "pay.shop.test", LATER, 0, 0],
    ["", "c", "3", "www.news.test", LATER, 0, 0],
  ]);
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-in-"));
  const app = await openApp({ agent, settings: { projects: [project], lang: "zh" }, env: fox.env, inspect: true });
  const jar = () =>
    app.main(
      "process.mainModule.require('electron').session.fromPartition('persist:web').cookies.get({}).then((all) => JSON.stringify(all.map((c) => c.domain + ' ' + c.name + '=' + c.value).sort()))",
    );
  const names = "[...document.querySelectorAll('.site .cut')].map((s) => s.textContent).join()";
  const choose = (site) =>
    app.run(`[...document.querySelectorAll('.site')].find((s) => s.textContent === "${site}").querySelector('input').click()`);
  const begin = () =>
    app.run(
      "[...document.querySelectorAll('.setting')].find((r) => r.textContent.startsWith('导入登录状态')).querySelector('button').click()",
    );
  try {
    await app.see(".pick", "fake-1");
    await app.key(",", 2);
    await app.see(".setting", "导入登录状态");
    await begin();
    await app.see("dialog[open] .origin", "Firefox"); // the profile without cookies is left out
    await app.is("document.querySelectorAll('dialog button.origin').length", 1);
    await app.see("dialog .sealed", "Chrome");
    await app.click("dialog .origin", "Firefox");
    await app.is(names, "localhost,news.test,shop.test");
    await app.is("document.querySelector('dialog .main').disabled", true);
    await choose("localhost");
    await choose("shop.test");
    await app.click("dialog .main", "导入 2 个网站");
    await app.gone("dialog[open]:not(.prefs)");
    await app.see(".setting", "已导入 2 个网站");
    assert.deepEqual(JSON.parse(await jar()), [".shop.test a=1", "localhost sid=fox-1", "pay.shop.test b=2"]);

    // From a file; what was read and not chosen is not kept.
    const file = path.join(project, "cookies.txt");
    const pick = async (text) => {
      fs.writeFileSync(file, text);
      const { result } = await app.call("Runtime.evaluate", { expression: "document.querySelector('dialog input[type=file]')" });
      await app.call("DOM.setFileInputFiles", { objectId: result.result.objectId, files: [file] });
    };
    await begin();
    await app.see("dialog[open] .by-hand", "cookie 文件");
    await pick("no cookies at all");
    await app.see("dialog .trouble", "没有还能用的 cookie");
    await pick(
      [line("localhost", "FALSE", "/", "FALSE", LATER, "sid", "file-1"), line("x.test", "FALSE", "/", "FALSE", LATER, "x", "1")].join("\n"),
    );
    await app.is(names, "localhost,x.test");
    await app.click("dialog .plain", "取消");
    await app.gone("dialog:not(.prefs)");
    const later = await app.run("window.studio.bringSignIns(['x.test']).then((r) => r.sites)");
    assert.equal(later, 0);

    // The page of such a site has it.
    await begin();
    await app.click("dialog .sealed button", "去登录");
    await app.see(".sheet:not([hidden]) .address");
    await app.run("document.querySelector('.sheet:not([hidden]) .address').focus()");
    await app.call("Input.insertText", { text: `http://localhost:${server.address().port}/who` });
    await app.key("Enter");
    await app.see(".tab[data-on]", "Page /who");
    assert.equal(kept, "sid=fox-1");
  } finally {
    await app.close();
    clean(project);
    clean(fox.root);
  }
});
