// A page of the board that is opened: its scripts run, its links lead to other pages, and it reaches nothing outside.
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
/** A click into the frame, `x` and `y` from its corner. */
const click = async (x, y) => {
  const at = await app.run("(({ x, y }) => [x, y])(document.querySelector('.one-page iframe').getBoundingClientRect())");
  for (const type of ["mousePressed", "mouseReleased"])
    await app.call("Input.dispatchMouseEvent", { type, x: at[0] + x, y: at[1] + y, button: "left", clickCount: 1 });
};
const TOP = "<style>body{margin:0}button,a,form{position:absolute;left:0;width:200px;height:50px;display:block}</style>";

test("an opened page works: what is clicked answers, and a link leads to another page of the board", async () => {
  await app.run(said);
  await draw([
    [
      "home",
      `${TOP}<button style="top:0" onclick="parent.postMessage('clicked ' + origin, '*')">Add</button><a style="top:60px" href="#detail">Open</a><a style="top:120px" href="https://pure.test/">Out</a>`,
    ],
    ["detail", `${TOP}<form style="top:0" onsubmit="parent.postMessage('sent', '*')"><button>Save</button></form>`],
  ]);
  await app.see(".end");
  await app.click(".page-name button[aria-label$='home']");
  await app.see(".one-page iframe");
  // It may take a moment to be there.
  await app.is(
    "new Promise((r) => setTimeout(r, 0)).then(() => document.querySelector('.one-page iframe').src.startsWith('pure-page:'))",
    true,
  );
  while (!(await app.run("heard.includes('clicked null')"))) await click(100, 25);
  await click(100, 145);
  await click(100, 85);
  await app.see(".one-page .leads-back", "detail");
  while (!(await app.run("heard.includes('sent')"))) await click(100, 25);
  await app.see(".one-page .leads-back", "detail");
  // The keys are in the page now, and Escape leads back all the same.
  await app.key("Escape");
  await app.gone(".one-page");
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
    await app.click(".page-name button[aria-label$='leaks']");
    await app.is("heard.includes('still:here')", true);
    const heard = await app.run("heard.filter((h) => typeof h === 'string')");
    assert.deepEqual(
      heard.filter((h) => h.endsWith(":yes")),
      [],
    );
    assert.ok(heard.includes("fetch:no") && heard.includes("window:no") && heard.includes("bridge:undefined"), heard.join());
    assert.deepEqual(calls, []);
    await app.see(".one-page .leads-back", "leaks");
  } finally {
    server.close();
    udp.close();
  }
});
