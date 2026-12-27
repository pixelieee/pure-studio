// A tab that the user opened is theirs: an agent looks at it, and does anything more only once the user lent it the tab.
import assert from "node:assert/strict";
import http from "node:http";
import { after, test } from "node:test";
import { Lending } from "../src/main/browser/lending.ts";
import { PageAsks } from "../src/main/browser/page-asks.ts";
import { clientOf, refIn } from "./mcp-client.mjs";
import { app, openShared, start } from "./shared.mjs";

openShared({ inspect: true });

const PAGE = `<label>标题 <input id="title"></label><label>内容 <input id="body"></label><a href="/next">下一页</a>
  <a href="#here">这里</a><canvas width="200" height="100" style="display:block" onclick="document.title = '画布'"></canvas>
  <button onclick="this.textContent = '按了'">按</button><div style="height:4000px"></div>`;
const server = http.createServer((q, a) => {
  a.setHeader("content-type", "text/html; charset=utf-8");
  a.end(`<!doctype html><title>页 ${q.url}</title>${q.url.startsWith("/mine") ? PAGE : `<h1>${q.url}</h1>`}`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const at = (path) => `http://localhost:${server.address().port}${path}`;
after(() => {
  server.closeAllConnections();
  server.close();
});

const names = "[...document.querySelectorAll('.tab')].map(e => e.textContent)";
const card = ".ask h2";
const QUESTION = "允许在你打开的标签里操作吗？";
/** In the main process: the page in sight. */
const inSight = `require("electron").BrowserWindow.getAllWindows()[0].contentView.children.find((v) => v.webContents && v.getVisible() && v.webContents.getURL().startsWith("http")).webContents`;
const openByHand = async (path) => {
  await app.key("t", 2);
  await app.is("document.activeElement.className", "address");
  await app.call("Input.insertText", { text: at(path) });
  await app.key("Enter");
  await app.see(".tab[data-on]", `页 ${path}`);
  const page = await app.page(path);
  await app.until(`${path} in sight`, async () => (await page.run("document.visibilityState")) === "visible");
  return page;
};
/** Begin a task with a page of the user's in front, and be its agent. */
async function agentAt(path = "/mine") {
  await start("my tools");
  await app.see(".end");
  const file = await app.run("[...document.querySelectorAll('.prose code')].at(-1).textContent");
  const page = await openByHand(path);
  await page.run("title.value = 'half a sen'; title.focus()");
  return { page, ...(await clientOf(file)) };
}
/** The user turns from the page to the window, as with a click in the card. */
const leave = () => app.main("require('electron').BrowserWindow.getAllWindows()[0].webContents.focus()");
/** All that the user would notice in the page. */
const stands = (page) =>
  page.run("[location.href, scrollY, title.value, body.value, document.activeElement.id, document.title, innerWidth].join(' | ')");
/** What is tried, and what came of it. */
const trying = (work) =>
  work.then(
    (text) => ({ text }),
    (e) => ({ error: e.message }),
  );

const ACTS = {
  "a click": (use, seen) => use("browser_click", { ref: refIn(seen, 'link "下一页"') }),
  "a text": (use, seen) => use("browser_type", { ref: refIn(seen, 'textbox "内容"'), text: "代理写的" }),
  "a key": (use, _, tab) => use("browser_press", { key: "x", tab }),
  "a scroll": (use) => use("browser_scroll", { to: "down" }),
  "another address": (use, _, tab) => use("browser_open", { url: at("/next"), tab }),
  "a click by its place": (use) => use("browser_click", { x: 50, y: 60 }),
};
for (const [what, act] of Object.entries(ACTS))
  test(`${what} in a tab of the user is asked about, and with a no nothing is done there`, async () => {
    const { page, use, call } = await agentAt();
    const seen = await use("browser_read");
    const [, tab] = /^tab: (web \d+), the user's/m.exec(seen);
    const { content } = await call("browser_screenshot");
    assert.equal(content.length, 2);
    const before = await stands(page);
    assert.equal(await app.run("document.querySelector('.ask')"), null, "to look at it needs no yes");
    const tried = trying(act(use, seen, tab));
    await app.see(card, QUESTION);
    await app.see(".ask dd", "页 /mine");
    await app.see(".ask dd", at("/mine").replace("http://", ""));
    assert.equal(await app.run("!!document.querySelector('.ask .more')"), false, "there is no yes for good");
    assert.equal(await stands(page), before);
    await app.click(".ask .no");
    assert.match((await tried).error, /This tab is the user's.* open http:\/\/localhost:\d+\/\w+ in a tab of your own/);
    await app.gone(".ask");
    // It is not asked again and again.
    await assert.rejects(act(use, seen, tab), /This tab is the user's/);
    assert.equal(await stands(page), before);
    assert.deepEqual(await app.run(names), ["页 /mine"]);
  });

test("in full auto it is asked too", async () => {
  await start("my tools");
  await app.see(".end");
  await app.click(".pick", "手动批准");
  await app.click(".entry", "全自动");
  if (await app.run("!!document.querySelector('dialog[open], .sure')")) await app.click("dialog button, .sure button", "开启");
  await app.see(".pick.hot", "全自动");
  const { use } = await clientOf(await app.run("[...document.querySelectorAll('.prose code')].at(-1).textContent"));
  const page = await openByHand("/mine");
  const seen = await use("browser_read");
  const tried = trying(use("browser_click", { ref: refIn(seen, 'button "按"') }));
  await app.see(card, QUESTION);
  assert.equal(await page.run("document.querySelector('button').textContent"), "按");
  await app.click(".ask .no");
  assert.match((await tried).error, /This tab is the user's/);
  assert.equal(await page.run("document.querySelector('button').textContent"), "按");
});

test("a yes is for this page and this turn", async () => {
  const { use } = await agentAt();
  let seen = await use("browser_read");
  const tried = trying(use("browser_type", { ref: refIn(seen, 'textbox "内容"'), text: "一" }));
  await app.see(card, QUESTION);
  await leave();
  await app.click(".ask .once");
  assert.match((await tried).text, /value="一"/);
  await app.gone(".ask");
  await use("browser_scroll", { to: "down" });
  // Another place of the same page, and one that the agent goes to there.
  await use("browser_click", { ref: refIn(seen, 'link "这里"') });
  assert.match(await use("browser_click", { ref: refIn(seen, 'link "下一页"') }), /heading "\/next"/);
  assert.match(await use("browser_open", { url: at("/mine2"), tab: /^tab: (web \d+)/m.exec(seen)[1] }), /textbox "内容"/);
  assert.equal(await app.run("document.querySelector('.ask')"), null);
  // The user goes to another page there.
  await app.main(`void ${inSight}.loadURL("${at("/mine3")}")`);
  await app.see(".tab[data-on]", "页 /mine3");
  seen = await use("browser_read");
  const again = trying(use("browser_click", { ref: refIn(seen, 'button "按"') }));
  await app.see(card, QUESTION);
  await app.click(".ask .once");
  assert.match((await again).text, /按了/);
  const ends = await app.run("document.querySelectorAll('.end').length");
  await app.type("which");
  await app.key("Enter");
  await app.is("document.querySelectorAll('.end').length", ends + 1);
  const later = trying(use("browser_scroll", { to: "down" }));
  await app.see(card, QUESTION);
  await app.click(".ask .no");
  assert.match((await later).error, /This tab is the user's/);
});

test("an address without a tab goes to one of the agent's own, which has its mark in the row", async () => {
  const { page, use } = await agentAt();
  const before = await stands(page);
  await use("browser_read");
  assert.match(await use("browser_open", { url: at("/next") }), /^tab: agent \d+\./m);
  assert.equal(await stands(page), before);
  assert.deepEqual(await app.run(names), ["页 /mine", "页 /next"]);
  const marks =
    "[...document.querySelectorAll('.tab')].map(e => [e.title.split('\\n').at(-1), e.querySelector('[role=tab]').getAttribute('aria-description')])";
  const [mine, own] = await app.run(marks);
  assert.deepEqual([mine[1], ...own], [null, "agent 打开的标签", "agent 打开的标签"]);
  assert.doesNotMatch(mine[0], /agent/);
  const signs = await app.run("[...document.querySelectorAll('.tab [role=tab] svg')].map(e => e.innerHTML)");
  assert.notEqual(signs[0], signs[1]);
});

test("while the user writes in a page the agent waits, also when they had begun before it read the page", async () => {
  const { page, use } = await agentAt();
  let seen = await use("browser_read");
  const first = trying(use("browser_type", { ref: refIn(seen, 'textbox "内容"'), text: "一" }));
  await app.see(card, QUESTION);
  await leave();
  await app.click(".ask .once");
  assert.match((await first).text, /value="一"/);
  await page.run("title.focus()");
  await app.main(`${inSight}.focus()`);
  const press = (letter) =>
    app.main(`(() => { for (const type of ["keyDown", "char", "keyUp"]) ${inSight}.sendInputEvent({ type, keyCode: "${letter}" }); })()`);
  await press("t");
  await app.until("the letter", () => page.run("title.value === 'half a sent'"));
  seen = await use("browser_read");
  let done = false;
  const second = trying(use("browser_type", { ref: refIn(seen, 'textbox "内容"'), text: "二" })).finally(() => {
    done = true;
  });
  // It would have been through with this long ago.
  await use("browser_read");
  assert.equal(done, false);
  await press("e");
  await app.until("the letter", () => page.run("title.value === 'half a sente'"));
  assert.equal(await page.run("body.value + document.activeElement.id"), "一title");
  await leave();
  // The user has written since it read the page.
  assert.match((await second).error, /has clicked or typed/);
  assert.equal(await page.run("body.value"), "一");
  seen = await use("browser_read");
  assert.match(await use("browser_type", { ref: refIn(seen, 'textbox "内容"'), text: "二" }), /value="二"/);
});

test("the agent gives up on a page that stays in the user's hand, and on a question that nobody can answer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const told = [];
  const asks = new PageAsks((news) => told.push(news.kind) > 0);
  let lent;
  const pages = {
    of: () => [{ id: "web 1", now: { url: "http://a.test/", title: "A" } }],
    mayAct: () => lent,
    lend: (_task, _id, _url, may) => {
      lent = may;
    },
    inHand: async () => true,
  };
  const waits = trying(new Lending(pages, asks).ready("t", "web 1", new AbortController().signal));
  asks.answer("ask 1", "no such answer");
  assert.match((await waits).error, /This tab is the user's/);
  assert.deepEqual(told, ["ask", "askOver"]);
  lent = true;
  let end;
  const hand = trying(new Lending(pages, asks).ready("t", "web 1", new AbortController().signal)).then((r) => {
    end = r;
  });
  for (let i = 0; i < 400 && !end; i++) {
    // The wait begins anew after each look.
    for (let j = 0; j < 5; j++) await null;
    t.mock.timers.tick(200);
  }
  await hand;
  assert.match(end.error, /The user is using this tab now/);
  lent = undefined;
  const nobody = new Lending(pages, new PageAsks(() => false));
  await assert.rejects(nobody.ready("t", "web 1", new AbortController().signal), /This tab is the user's/);
});
