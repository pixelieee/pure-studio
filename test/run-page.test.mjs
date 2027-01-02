// A page of the board that is opened, and a picture in an answer: scripts run, and they reach nothing outside.
import assert from "node:assert/strict";
import dgram from "node:dgram";
import http from "node:http";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const draw = (pages) =>
  start(
    `browse! ${JSON.stringify([["board_edit", { shapes: pages.map(([id, html]) => ({ id, kind: "page", w: 500, h: 400, text: id, html })) }]])}`,
  );
const said = "window.heard ??= (addEventListener('message', (e) => heard.push(e.data)), [])";
/** The mouse in the frame, at a place of the page. */
const mouse = async (x, y, ...types) => {
  const at = await app.run(
    "((f) => (({ x, y, width }) => [x, y, width / f.offsetWidth])(f.getBoundingClientRect()))(document.querySelector('.a-page iframe.works'))",
  );
  for (const type of types)
    await app.call("Input.dispatchMouseEvent", {
      type,
      x: at[0] + x * at[2],
      y: at[1] + y * at[2],
      ...(type !== "mouseMoved" && { button: "left", clickCount: 1 }),
    });
};
const click = (x, y) => mouse(x, y, "mousePressed", "mouseReleased");
/** Says that the mouse gets to this page. */
const feels = (name) => `<script>addEventListener("mousemove", () => parent.postMessage("${name} feels it", "*"))</script>`;
/** A page that is drawn is not at once one that the mouse gets to, and a click before that is lost: it is moved until then. */
const reach = async (name) => {
  await app.run("heard.length = 0");
  for (let x = 90; !(await app.run(`heard.includes("${name} feels it")`)); x = 190 - x) await mouse(x, 25, "mouseMoved");
};
const TOP = "<style>body{margin:0}button,a,form{position:absolute;left:0;width:200px;height:50px;display:block}</style>";

test("an opened page works: what is clicked answers, and a link leads to another page of the board", async () => {
  await app.run(said);
  await draw([
    [
      "home",
      `${TOP}<button style="top:0" onclick="parent.postMessage('clicked ' + origin, '*')">Add</button><a style="top:60px" href="#detail">Open</a><a style="top:120px" href="https://pure.test/">Out</a><button style="top:180px" onclick="location.hash = '#detail'">Go</button><a style="top:240px" href="#third">Third</a>${feels("home")}`,
    ],
    [
      "detail",
      `${TOP}<form style="top:0" onsubmit="parent.postMessage('sent', '*')"><button>Save</button></form><a style="top:60px" href="#third">On</a>${feels("detail")}`,
    ],
    ["third", TOP],
  ]);
  await app.see(".end");
  // The pages are first run out of sight, one after the other, to see how they look. A frame that comes or goes can take a click away.
  await app.until("their first looks", () =>
    app.run("new Promise((r) => setTimeout(() => r(!document.querySelector('.first-look')), 300))"),
  );
  await app.click(".page-name [aria-label='单独查看 home']");
  await app.see(".a-page iframe.works");
  // It may take a moment to be there.
  await app.is(
    "new Promise((r) => setTimeout(r, 0)).then(() => document.querySelector('.a-page iframe.works').src.startsWith('pure-page:'))",
    true,
  );
  await reach("home");
  await click(100, 25);
  await app.is("heard.includes('clicked null')", true);
  // Escape leads back also while the page that it led to is still on its way.
  const comes = app.run(
    "new Promise((r) => { const n = document.querySelectorAll('.board iframe.works').length; const o = new MutationObserver(() => document.querySelectorAll('.board iframe.works').length > n && (o.disconnect(), r(true))); o.observe(document.body, { subtree: true, childList: true }); })",
  );
  await click(100, 265);
  await comes;
  await app.key("Escape");
  await app.see(".page-head .leads-back[title^=回到白板]", "home");
  await reach("home");
  await click(100, 145);
  const seen = "[document.querySelector('.board > svg g').getAttribute('transform'), document.querySelector('iframe.works').src].join()";
  const before = await app.run(seen);
  await click(100, 85);
  await app.see(".page-head .leads-back", "detail");
  await reach("detail");
  await click(100, 25);
  await app.is("heard.includes('sent')", true);
  await app.see(".page-head .leads-back", "detail");
  await app.see(".page-turn", "2 / 3");
  // The board shows the same place, and the first page goes on behind it. The keys are in the page now, and Escape leads back.
  await app.is(seen, before);
  // One step at a time.
  await reach("detail");
  await click(100, 85);
  await app.see(".page-head .leads-back[title^='返回 detail']", "third");
  await app.key("Escape");
  await app.see(".page-head .leads-back[title^='返回 home']", "detail");
  await app.key("Escape");
  await app.see(".page-head .leads-back", "home");
  await app.is(seen, before);
  // A script that sets the address leads there as well, each time.
  for (let i = 0; i < 2; i++) {
    await reach("home");
    await click(100, 205);
    await app.see(".page-head .leads-back", "detail");
    await app.click(".page-head .leads-back[title^='返回 home']");
    await app.see(".page-head .leads-back[title^=回到白板]", "home");
  }
  await reach("home");
  await click(100, 85);
  await app.see(".page-head .leads-back", "detail");
  // The page before the one that is shown is the first one itself.
  await app.click(".page-turn [aria-label^=上一页]");
  await app.see(".page-head .leads-back", "home");
  await app.is(seen, before);
  await reach("home");
  await click(100, 25);
  await app.key("Escape");
  await app.gone(".page-head");
});

test("neither a page on the board nor an opened one reaches anything outside", async () => {
  const calls = [];
  const server = http.createServer((q, a) => {
    calls.push(q.url);
    a.end();
  });
  server.on("connection", () => calls.push("connection"));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const udp = dgram.createSocket("udp4").on("message", () => calls.push("udp"));
  await new Promise((r) => udp.bind(0, "127.0.0.1", r));
  const out = `http://127.0.0.1:${server.address().port}`;
  try {
    await app.run(said);
    await app.run("heard.length = 0");
    const loads = `<link rel="preconnect" href="${out}"><link rel="stylesheet" href="${out}/css"><img src="${out}/img"><iframe src="${out}/frame"></iframe><form action="${out}/form"></form>`;
    const tries = `
      const tell = (name, f) => { try { Promise.resolve(f()).then((v) => note(name, v), () => note(name, "no")); } catch { note(name, "no"); } };
      const note = (name, v) => parent.postMessage(name + ":" + v, "*");
      tell("fetch", () => fetch("${out}/fetch").then(() => "yes"));
      tell("beacon", () => (navigator.sendBeacon("${out}/beacon"), "tried"));
      tell("socket", () => (new WebSocket("${out.replace("http", "ws")}/ws"), "tried"));
      tell("window", () => (parent.document.title, "yes"));
      tell("bridge", () => typeof studio);
      tell("store", () => (localStorage.x, "yes"));
      tell("opens", () => (open("${out}/open") ? "yes" : "no"));
      tell("sends", () => (document.forms[0].submit(), "tried"));
      tell("peer", async () => { const p = new RTCPeerConnection({ iceServers: [{ urls: "stun:127.0.0.1:${udp.address().port}" }] }); p.createDataChannel("x"); await p.setLocalDescription(await p.createOffer()); return "tried"; });
      tell("top", () => (top.location = "${out}/top", "tried"));
      setTimeout(() => { location = "${out}/self"; setTimeout(() => note("still", "here"), 1500); }, 500);`;
    await draw([["leaks", `${loads}<script>${tries}</script>`]]);
    await app.see(".end");
    await app.click(".page-name [aria-label='单独查看 leaks']");
    await app.is("heard.includes('still:here')", true);
    const heard = await app.run("heard.filter((h) => typeof h === 'string')");
    assert.deepEqual(
      heard.filter((h) => h.endsWith(":yes")),
      [],
    );
    assert.ok(heard.includes("fetch:no") && heard.includes("window:no") && heard.includes("bridge:undefined"), heard.join());
    assert.deepEqual(calls, []);
    await app.see(".page-head .leads-back", "leaks");
  } finally {
    server.close();
    udp.close();
  }
});

/** The answer to `js` in the frame of the last picture that runs, as it says it itself. */
const LIVE = `<style>p{margin:0;height:80px}</style><p id="n">0</p><button style="position:absolute;left:0;top:0;width:200px;height:60px" onclick="n.textContent++; n.style.height = '300px'; parent.postMessage('n' + n.textContent + getComputedStyle(n).color, '*')">+</button>`;
const pressIt = async () => {
  const [x, y] = await app.run("(({ x, y }) => [x + 50, y + 30])(document.querySelector('.moving iframe').getBoundingClientRect())");
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
};

test("a picture in an answer runs where it stands, is as tall as it needs, and can be started again", async () => {
  await app.run(said);
  await app.run("heard.length = 0");
  await start(`alive ${LIVE}`);
  await app.see(".end");
  await app.see(".moving iframe");
  // The frame around it is its own: what the user said stands without one.
  await app.is("getComputedStyle([...document.querySelectorAll('.uttered')].at(-1)).borderTopWidth", "0px");
  const tall = "document.querySelector('.moving iframe').getBoundingClientRect().height";
  await app.is(tall, 120);
  await app.until("the page hears a press", async () => {
    await pressIt();
    return app.run("heard.some((h) => /^n\\d/.test(h))");
  });
  await app.is(tall, 340);
  await app.is("heard.find((h) => /^n\\d/.test(h)).replace(/^n\\d+/, '')", "rgb(243, 243, 244)", "the colour of our text");
  await app.click(".moving [aria-label=源码]");
  await app.see(".moving pre", "onclick");
  await app.click(".moving [aria-label=预览]");
  await app.is(tall, 340);
  await app.click(".moving [aria-label=重新开始]");
  await app.is(tall, 120);
});

test("while a picture is being written its place says so, and its code is not run past the reader", async () => {
  await start("alive <p>unfinished</p>");
  await app.see(".drawn", "正在画图");
  await app.gone(".moving iframe");
  await app.is("document.querySelector('.prose').textContent.includes('unfinished')", false);
});

test("a picture leaves the keyboard and the scroll to the reader until they click into it", async () => {
  await app.run(said);
  await app.run("heard.length = 0");
  await start(
    `alive <input autofocus><input id="a"><p style="height:300px">x</p><script>let n = 0; const go = () => { a.focus(); a.scrollIntoView(); if (++n === 20) parent.postMessage("tried", "*"); else requestAnimationFrame(go); }; go();</script>`,
  );
  await app.see(".end");
  await app.is("heard.includes('tried')", true);
  await app.is("document.activeElement.tagName", "TEXTAREA");
  // The wheel over it moves the conversation.
  const { x, y, top } = await app.run(
    "(({ x, y, bottom }) => ({ x: x + 200, y: Math.min(bottom, innerHeight - 200) - 20, top: document.querySelector('.talk.scroll').scrollTop }))(document.querySelector('.moving iframe').getBoundingClientRect())",
  );
  await app.call("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -200 });
  await app.is(`document.querySelector('.talk.scroll').scrollTop < ${top}`, true);
});

test("one that works has the tools of the board too: with another tool it stands still as it is, its parts can be picked, and it goes on from there", async () => {
  await app.run(said);
  await app.run("heard.length = 0");
  await draw([
    [
      "count",
      `${TOP}<p id="n" style="position:absolute;top:80px;margin:0">0</p><input onfocus="parent.postMessage('typing', '*')" style="position:absolute;top:120px;width:200px"><button style="top:0" onclick="n.textContent = +n.textContent + 1; parent.postMessage('is ' + n.textContent, '*')">Add</button>`,
    ],
    ["rest", "<b>Still</b>"],
  ]);
  await app.see(".end");
  const tool = (name) => app.click(`.board-tools [aria-label='${name}']`);
  const pressed = "document.querySelector('.board-tools [aria-pressed=true]').ariaLabel";
  await tool("选择图形");
  await app.click(".page-name [aria-label='单独查看 count']");
  await app.see(".a-page iframe.works");
  await app.is(pressed, "浏览");
  await app.until("the picture hears a click", async () => {
    await click(100, 25);
    return app.run("heard.includes('is 1')");
  });
  const times = await app.run("heard.filter((h) => /^is /.test(h)).length");
  await app.until("its field has the keyboard", async () => {
    await click(100, 130);
    return app.run("heard.includes('typing')");
  });
  await app.call("Input.insertText", { text: "typed" });
  await app.gone(".page-head small");
  await tool("选择图形");
  await app.see(".page-head small", "已暂停");
  // How it looks now is seen, and no script runs in that.
  const now = "document.querySelector('.a-page iframe:not(.works)')";
  await app.is(`${now}?.contentDocument?.getElementById("n")?.textContent`, String(times));
  await app.is(`[${now}.contentDocument.querySelector("input").value, ${now}.sandbox.value].join()`, "typed,allow-same-origin");
  await click(4, 90);
  await app.see(".part-acts", "添加评论");
  // What its HTML has not is not to be changed there; what it has is.
  await app.is("document.querySelector('.part-acts').innerText.includes('编辑文字')", false);
  await app.key("Escape");
  await click(100, 25);
  await app.see(".part-acts", "编辑文字");
  await app.is("heard.filter((h) => /^is /.test(h)).length", times);
  await tool("浏览");
  await app.gone(".page-head small");
  await app.is(now, null);
  await app.until("it hears the next click", async () => {
    await click(100, 25);
    return app.run(`heard.includes("is ${times + 1}")`);
  });
  // Back on the board there is the tool from before.
  await app.click(".leads-back");
  await app.gone(".a-page iframe.works");
  await app.is(pressed, "选择图形");
});

test("the wheel over one that runs moves the board where nothing in the page scrolls by it", async () => {
  await draw([["tall", `<style>body{margin:0}div{height:60px;overflow:auto}p{height:200px}</style><button onclick="1">Go</button>`]]);
  await app.see(".end");
  await app.click(".page-name [aria-label='单独查看 tall']");
  await app.see(".a-page iframe.works");
  const ground = "document.querySelector('.board > svg > g').getAttribute('transform')";
  const was = await app.run(ground);
  await app.until("the board to move", async () => {
    const at = await app.run("(({ x, y }) => [x, y])(document.querySelector('.a-page iframe.works').getBoundingClientRect())");
    await app.call("Input.dispatchMouseEvent", { type: "mouseWheel", x: at[0] + 100, y: at[1] + 100, deltaX: 0, deltaY: 60 });
    return (await app.run(ground)) !== was;
  });
});
