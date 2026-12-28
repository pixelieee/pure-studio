// Web pages in the pane, from a server of the test on this computer: how they open, what they cannot reach, and that
// they give way.
import assert from "node:assert/strict";
import http from "node:http";
import { after, test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

// Longer than Chromium takes to note where a page is scrolled to, which is a second.
process.env.PURE_STUDIO_UNSEEN = "2500";
Object.assign(process.env, { PURE_STUDIO_SHELL: process.execPath, NODE_REPL_HISTORY: "", NO_COLOR: "1" });
// With a microphone, also on a machine without one: only then is "no" the answer of the window.
openShared({ inspect: true, args: ["--use-fake-device-for-media-stream"] });

const asked = [];
/** The cookies that came with the last request for /who. */
let kept;
const server = http.createServer((q, a) => {
  asked.push(q.url);
  if (q.url === "/who") kept = q.headers.cookie ?? "";
  if (q.url === "/file") a.setHeader("content-disposition", "attachment; filename=x.bin");
  a.setHeader("content-type", "text/html; charset=utf-8");
  a.end(`<!doctype html><title>Page ${q.url}</title><h1>${q.url}</h1>
    <a id="next" href="/next">next</a><a id="tab" href="/tab" target="_blank">tab</a><a id="file" href="/file">file</a>
    <a id="disk" href="file:///c:/">disk</a><input id="field" name="field"><div style="height:3000px"></div>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
const at = (path) => `http://localhost:${port}${path}`;
after(() => {
  server.closeAllConnections();
  server.close();
});

const front = ".tab[data-on]";
const address = "document.querySelector('.sheet:not([hidden]) .address').value";
const go = async (text) => {
  await app.run("document.querySelector('.sheet:not([hidden]) .address').focus()");
  await app.run("document.querySelector('.sheet:not([hidden]) .address').select()");
  await app.call("Input.insertText", { text });
  await app.key("Enter");
};
/** A page once it is seen. Before Chromium has painted it, it drops every click. */
const inSight = async (path) => {
  const page = await app.page(path);
  await app.until(`${path} in sight`, async () => (await page.run("document.visibilityState")) === "visible");
  await page.run("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
  return page;
};
/** A real click in a page. */
const clickIn = async (page, selector, modifiers = 0) => {
  const [x, y] = await page.run(
    `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + 5, r.y + 5]; })()`,
  );
  for (const type of ["mousePressed", "mouseReleased"])
    await page.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, modifiers });
};

test("an address opens in a tab that goes by the title of the page, and the page goes back and forward", async () => {
  await start("which page");
  await app.see(".end");
  await app.key("t", 2);
  await app.is("document.activeElement.className", "address");
  await go("no address");
  await app.is("document.querySelector('.address').ariaInvalid", "true");
  await app.see(".wrong-address", "网址不能包含空格");
  await go("example");
  await app.see(".wrong-address", "网址不完整");
  await go(`:${port}/one`);
  await app.see(front, "Page /one");
  await app.is(address, `localhost:${port}/one`);
  const page = await inSight("/one");
  // Nobody clicked: no tab for this one.
  await page.run("window.open('/unasked')");
  await clickIn(page, "#next");
  await app.see(front, "Page /next");
  await app.click(".sheet:not([hidden]) .steers [aria-label=后退]");
  await app.see(front, "Page /one");
  await app.click(".sheet:not([hidden]) .steers [aria-label=前进]");
  await app.see(front, "Page /next");
  await app.click(".sheet:not([hidden]) .steers [aria-label=后退]");
  await app.see(front, "Page /one");
});

test("a page has no way to the window, to this computer or to a permission", async () => {
  const page = await inSight("/one");
  assert.equal(
    await page.run("[typeof studio, typeof require, typeof process, typeof module].join()"),
    "undefined,undefined,undefined,undefined",
  );
  assert.equal(await page.run("window.opener === null && window.parent === window"), true);
  assert.equal(await page.run("Notification.requestPermission()"), "denied");
  assert.equal(
    await page.run("new Promise(r => navigator.geolocation.getCurrentPosition(() => r('told'), e => r(e.code)))"),
    1,
    "the place of the computer",
  );
  assert.equal(await page.run("navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'heard', e => e.name)"), "NotAllowedError");
  assert.doesNotMatch(await page.run("navigator.userAgent"), /electron|pure/i);
  await clickIn(page, "#disk");
  await clickIn(page, "#file");
  await app.see(".trouble", "这里不能下载");
  assert.equal(await page.run("location.pathname"), "/one");
});

test("a page opens another one as a tab, and only after a click", async () => {
  const page = await inSight("/one");
  // A second one for the same click, once the first is surely there.
  await page.run(`document.querySelector('#tab').addEventListener('click', () => setTimeout(() => {
    open('/unasked');
    window.tried = (window.tried ?? 0) + 1;
  }, 300))`);
  const tried = (n) => app.until("the second page to be asked for", async () => (await page.run("window.tried")) === n);
  await clickIn(page, "#tab", 2);
  await tried(1);
  const waits = `localhost:${port}/tab`;
  await app.is(names, ["Page /one*", waits]);
  assert.ok(!asked.includes("/tab"), "a tab behind loads when it is looked at");
  await clickIn(page, "#tab");
  await tried(2);
  await app.is(names, ["Page /one", "Page /tab*", waits]);
  assert.ok(!asked.includes("/unasked"));
  for (let i = 0; i < 2; i++) {
    await app.click(".tab [role=tab]", "/tab");
    await app.key("w", 2);
  }
  await app.is(names, ["Page /one*"]);
});

test("the keys of the window work in a page, and all others are the page's", async () => {
  const page = await inSight("/one");
  // From the main process, as the system would: what the debugging protocol sends to a page never meets the window.
  const key = (keyCode) =>
    app.main(`(() => {
      const page = require("electron").webContents.getAllWebContents().find((c) => c.getURL().endsWith("/one"));
      for (const type of ["keyDown", "keyUp"]) page.sendInputEvent({ type, keyCode: "${keyCode}", modifiers: ["control"] });
    })()`);
  await page.run("window.got = []; addEventListener('keydown', e => got.push(e.key))");
  await key("K");
  await app.until("the key in the page", async () => (await page.run("got.join()")) === "k");
  await app.gone(".find");
  const before = asked.length;
  await key("R");
  await app.until("the page again", () => asked.length > before);
  await app.until("the page", async () => (await page.run("document.readyState")) === "complete");
  await key("L");
  await app.is("document.activeElement.className", "address");
  await key("W");
  await app.gone(".tab");
  await app.until("its process to end", async () => !(await app.pages()).length);
});

test("a page stays in its place when the window gets wider and narrower", async () => {
  await app.key("t", 2);
  await go(at("/place"));
  await inSight("/place");
  const free = () =>
    app.run(
      "(() => { const r = document.querySelector('.webpage.framed').getBoundingClientRect(); return [r.x, r.width].map(Math.round).join(); })()",
    );
  const window = "require('electron').BrowserWindow.getAllWindows()[0]";
  const lies = () =>
    app.main(
      `(() => { const b = ${window}.contentView.children.find((v) => v.webContents?.getURL().endsWith("/place")).getBounds(); return [b.x, b.width].join(); })()`,
    );
  // Drawn by the user, the pane keeps its width, and only moves.
  await app.run("document.querySelector('[aria-label=\"右侧栏的宽度\"]').focus()");
  await app.key("ArrowLeft");
  await app.until("the width to be kept", () => app.settings().pane > 0);
  for (const by of [160, -160]) {
    const was = await free();
    await app.main(`(() => { const w = ${window}; const b = w.getBounds(); w.setBounds({ ...b, width: b.width + ${by} }); })()`);
    await app.until("the other width", async () => (await free()) !== was);
    await app.until("the page in its place", async () => (await lies()) === (await free()));
  }
  await app.key("w", 2);
  await app.gone(".tab");
  await app.until("its process to end", async () => !(await app.pages()).length);
});

test("a page that is not seen for a while ends, and comes back as it was left", async () => {
  await app.key("t", 2);
  await go(at("/long"));
  await app.see(front, "Page /long");
  const page = await inSight("/long");
  await page.run("document.querySelector('#field').value = 'typed'; scrollTo(0, 700)");
  await app.tab("文件");
  await app.until("the page to end", async () => !(await app.pages()).length);
  await app.see(".tab", "Page /long");
  await app.click(".tab [role=tab]", "Page /long");
  const again = await app.page("/long");
  await app.until("its place", async () => (await again.run("scrollY")) === 700);
  assert.equal(await again.run("document.querySelector('#field').value"), "typed");
  await app.see(front, "Page /long");
});

test("a menu over a page is seen: a picture stands in for the page until it closes", async () => {
  const page = await inSight("/long");
  const seen = () => page.run("document.visibilityState");
  await app.click(".top > .round:has(+ .menu)");
  await app.see(".top .menu:popover-open");
  await app.until("the page out of sight", async () => (await seen()) === "hidden");
  await app.is("document.querySelector('.webpage img').src.slice(0, 14)", "data:image/png");
  await app.key("Escape");
  await app.until("the page in sight again", async () => (await seen()) === "visible");
  await app.gone(".webpage img");
  // The search is taken out of the window as it closes, and says nothing of it.
  await app.key("l", 2);
  await app.key("k", 2);
  await app.see(".find");
  await app.until("the page behind the search", async () => (await seen()) === "hidden");
  await app.key("Escape");
  await app.until("the page back from the search", async () => (await seen()) === "visible");
  await app.gone(".webpage img");
});

/** A button in a page that does this when it is clicked. */
const button = (page, id, does) =>
  page.run(`document.body.insertAdjacentHTML("afterbegin", '<button id="${id}">${id}</button>');
    document.querySelector("#${id}").onclick = () => { ${does} }; true`);
const names = "[...document.querySelectorAll('.tab')].map(e => e.textContent + (e.matches('[data-on]') ? '*' : ''))";

test("a sign-in in a page of its own tells the one that asked for it, which waits, and closes itself", async () => {
  await start("which sign-in");
  await app.see(".end");
  await app.key("t", 2);
  await go(at("/other"));
  await app.key("t", 2);
  await go(at("/shop"));
  await app.see(front, "Page /shop");
  const shop = await inSight("/shop");
  await shop.run("window.told = ''; addEventListener('message', e => { told = e.data })");
  // It asks for more than it has itself.
  await button(
    shop,
    "enter",
    "window.w = open('/who', 'who', 'popup,width=400,height=500,nodeIntegration=yes,contextIsolation=no,webviewTag=yes')",
  );
  await clickIn(shop, "#enter");
  await app.is(names, ["Page /other", "Page /shop", "Page /who*"]);
  await app.is(address, `localhost:${port}/who`);
  const who = await inSight("/who");
  assert.equal(
    await who.run(
      "[typeof studio, typeof require, typeof process, document.createElement('webview') instanceof HTMLUnknownElement || !('src' in document.createElement('webview'))].join()",
    ),
    "undefined,undefined,undefined,true",
  );
  assert.equal(await who.run("Notification.requestPermission()"), "denied");
  // Another page is looked at and left again. Once that one has ended, the shop was out of sight for longer.
  await app.click(".tab [role=tab]", "/other");
  await inSight("/other");
  await app.click(".tab [role=tab]", "/who");
  await app.until("the other one to end", async () => !(await app.pages()).some((url) => url.endsWith("/other")));
  await who.run("opener.postMessage('signed in', '*')");
  await app.until("the word of it", async () => (await shop.run("told")) === "signed in");
  // It may be gone before it can answer.
  await who.run("close()").catch(() => {});
  await app.is(names, ["Page /other", "Page /shop*"]);
  assert.equal(await shop.run("w.closed"), true);
});

test("what a page writes into one it opened is never seen under the address of another", async () => {
  const shop = await inSight("/shop");
  await button(shop, "empty", "window.w = open('about:blank', 'later', 'popup'); w.document.write('<title>Bank</title>')");
  await clickIn(shop, "#empty");
  await app.until(
    "a tab without an address",
    async () => (await app.run(address)) === "" && (await app.run("document.querySelectorAll('.tab').length")) === 3,
  );
  await shop.run(`w.location = "/later"; true`);
  await app.see(front, "Page /later");
  await app.is(address, `localhost:${port}/later`);
  const later = await inSight("/later");
  await shop.run("w.location = 'about:blank'; true");
  await app.is(address, "");
  await app.until("it out of sight", async () => (await later.run("document.visibilityState")) === "hidden");
  await app.key("w", 2);
  await app.is(names, ["Page /other", "Page /shop*"]);
  assert.equal(await shop.run("w.closed"), true);
});

test("what the pages kept is cleared after a question, and the page begins anew", async () => {
  const shop = await inSight("/shop");
  await shop.run("document.cookie = 'who=me; max-age=9999'; localStorage.who = 'me'; true");
  await go(at("/who"));
  await app.see(front, "Page /who");
  assert.equal(kept, "who=me");
  await app.key(",", 2);
  await app.click(".setting:has(.said) button", "清除");
  await app.see("dialog.sure[open]", "退出登录");
  await app.click("dialog.sure button", "取消");
  await app.gone("dialog.sure");
  await app.click(".setting:has(.said) button", "清除");
  kept = undefined;
  await app.click("dialog.sure .main", "清除");
  await app.see(".setting [role=status]", "已清除");
  await app.key("Escape");
  await app.until("the page again", () => kept === "");
  const who = await inSight("/who");
  assert.equal(await who.run("localStorage.length + document.cookie"), "0");
  await app.see(front, "Page /who");
});

/** The rows of a new page: "Page /one|localhost:1/one". */
const offers =
  "[...document.querySelectorAll('.sheet:not([hidden]) .offered .hit')].map(e => [...e.querySelectorAll('.cut')].map(c => c.textContent).join('|'))";

test("a new page offers what was opened last and what runs here, and nothing once that is forgotten", async (t) => {
  // Clearing forgot what was opened before; the page that came back was not opened by anybody.
  await go(at("/first"));
  await app.see(front, "Page /first");
  await go(at("/second"));
  await app.see(front, "Page /second");
  const second = await inSight("/second");
  await clickIn(second, "#next");
  await app.see(front, "Page /next");
  await app.key("t", 2);
  // Where the page led by itself is not among them.
  await app.is(`${offers}.filter(o => o.startsWith("Page"))`, [
    `Page /second|localhost:${port}/second`,
    `Page /first|localhost:${port}/first`,
  ]);
  await app.call("Input.insertText", { text: "FIRST" });
  await app.is(offers, [`Page /first|localhost:${port}/first`]);
  await app.key("Enter");
  await app.see(front, "Page /first");
  await app.key("w", 2);

  // A server with a low port stands first, however many run on this machine.
  const own = http.createServer((_, a) => a.end("<title>Own</title>"));
  t.after(() => own.close());
  let low = 1100;
  while (!(await new Promise((r) => own.once("error", () => r(false)).listen(low, "127.0.0.1", () => r(true))))) low++;
  // The system names a program when it gets to it, which no time is long enough for. From then on the name is known.
  assert.ok((await app.run("studio.localServers()")).some((s) => s.url === `http://localhost:${low}/`));
  await app.key("t", 2);
  await app.see(".offered .hit", `localhost:${low}`);
  await app.key("ArrowDown");
  await app.is("document.querySelector('.offered [aria-selected=true]').title", at("/first"));
  await app.click(".offered .hit", `localhost:${low}`);
  await app.see(front, "Own");
  await app.key("w", 2);
  // Its port alone is enough.
  await app.key("t", 2);
  await app.see(".offered .hit", `localhost:${low}`);
  await app.call("Input.insertText", { text: String(low) });
  await app.key("Enter");
  await app.see(front, "Own");
  await app.key("w", 2);

  await app.key(",", 2);
  await app.click(".setting:has(.said) button", "清除");
  await app.click("dialog.sure .main", "清除");
  await app.see(".setting [role=status]", "已清除");
  await app.key("Escape");
  await app.key("t", 2);
  await app.see(".offered .hit", `localhost:${low}`);
  await app.is(`${offers}.filter(o => o.includes("Page"))`, []);
  await app.key("w", 2);
});

test("what was said about a page goes with it", async () => {
  await go(at("/one"));
  await app.see(front, "Page /one");
  const page = await inSight("/one");
  await clickIn(page, "#file");
  await app.see(".trouble", "这里不能下载");
  await go(at("/two"));
  await app.see(front, "Page /two");
  await app.gone(".trouble");
});

test("a picture of the page goes into the message", async () => {
  await app.click(".sheet:not([hidden]) .steers [aria-label=截图到消息]");
  await app.see(".thumbs");
  await app.is("document.querySelector('.thumbs img').naturalWidth > 100", true);
  await app.is("document.activeElement.id", "message");
});

test("a server that is not there is named, and tried again", async () => {
  const other = http.createServer((_, a) => a.end("<title>Late</title>"));
  await new Promise((r) => other.listen(0, "127.0.0.1", r));
  const { port: late } = other.address();
  await new Promise((r) => other.close(r));
  await go(`127.0.0.1:${late}`);
  await app.see(".lost", "没有服务在这个地址运行");
  await app.see(".lost", `127.0.0.1:${late}`);
  await new Promise((r) => other.listen(late, "127.0.0.1", r));
  await app.click(".sheet:not([hidden]) .lost button", "重新加载");
  await app.see(front, "Late");
  other.closeAllConnections();
  other.close();
});

test("links to this computer open here, from an answer, a terminal and the search; others in the user's own browser", async () => {
  await start(`link [here](${at("/answer")}) [there](https://example.com/)`);
  await app.click(".prose a", "there");
  await app.click(".prose a", "here");
  await app.see(front, "Page /answer");
  await app.is("document.querySelectorAll('.tab').length", 1);
  await app.tab("终端");
  const rows = "document.querySelector('.xterm-rows')";
  await app.until("the prompt", async () => (await app.run(`${rows}?.innerText ?? ''`)).includes(">"));
  await app.call("Input.insertText", { text: `'here ' + 'localhost:${port}/' + 'terminal'` });
  await app.key("Enter");
  const place = `(() => { const row = [...${rows}.children].find(r => r.textContent.includes('/terminal')); if (!row) return null;
    const r = row.getBoundingClientRect(); return [r.x + 80, r.y + r.height / 2]; })()`;
  const [x, y] = await app.until("the address in the terminal", () => app.run(place));
  // What is printed after it takes the link away again.
  await app.until("the next prompt", async () => (await app.run(`${rows}.innerText`)).trimEnd().endsWith(">"));
  // The terminal finds its links under the mouse.
  await app.until("the link", async () => {
    await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + Math.random(), y });
    return app.run("!!document.querySelector('.xterm-cursor-pointer')");
  });
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  await app.see(front, "Page /terminal");
  await app.tab("文件");
  await app.click(".sheet:not([hidden]) .hunt input");
  await app.run("document.querySelector('.sheet:not([hidden]) .hunt input').focus()");
  await app.call("Input.insertText", { text: `localhost:${port}/answer` });
  await app.key("Enter");
  // The tab that has it already.
  await app.see(front, "Page /answer");
  await app.is("document.querySelectorAll('.tab.is-web').length", 2);
});
