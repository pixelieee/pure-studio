// Pointing at something in a web page: what the message gets of it, what is left out, and how it ends.
import assert from "node:assert/strict";
import http from "node:http";
import { after, test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared({ inspect: true });

const PAGE = `<!doctype html><title>Shop</title><style>body { margin: 0 } main > * { display: block; margin: 10px; width: 200px; height: 40px }</style>
  <main><button class="buy" onclick="document.title = 'bought'">Buy <b>now</b></button><button>Later</button>
  <input id="pw" type="password" value="hunter2"><input id="mail" value="me@example.com" placeholder="Mail">
  <iframe src="/inner" style="height:80px"></iframe></main>
  <script>
    function BuyButton() {} function Shop() {}
    const from = { fileName: "src/Shop.jsx", lineNumber: 12 };
    document.querySelector(".buy").__reactFiber$x = { type: "button", return: { type: BuyButton, _debugSource: from, return: { type: Shop } } };
  </script>`;
const server = http.createServer((q, a) => {
  a.setHeader("content-type", "text/html; charset=utf-8");
  a.end(q.url === "/inner" ? "<!doctype html><style>body { margin: 0 }</style><p id=in>Inside</p>" : PAGE);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
after(() => {
  server.closeAllConnections();
  server.close();
});

const toolbar = ".sheet:not([hidden]) .steers [aria-label=选取元素]";
const pressed = `document.querySelector("${toolbar}").ariaPressed`;
/** As the system would send it: a pointer, or a key. */
const send = (...events) =>
  app.main(`(() => {
    const page = require("electron").webContents.getAllWebContents().find((c) => c.getURL().startsWith("http://localhost:${port}/"));
    for (const e of ${JSON.stringify(events)}) page.sendInputEvent(e);
  })()`);
const at = (x, y) =>
  send(
    { type: "mouseMove", x, y },
    { type: "mouseDown", x, y, button: "left", clickCount: 1 },
    { type: "mouseUp", x, y, button: "left", clickCount: 1 },
  );
const quoted = "document.querySelector('.quotes > div:last-child .cut')?.title ?? ''";
/** Whether Chromium takes the next click in the page as pointing, as it answered last. */
const listen = () =>
  app.main(`(() => {
    const { debugger: bug } = require("electron").webContents.getAllWebContents().find((c) => c.getURL().startsWith("http://localhost:${port}/"));
    const send = bug.sendCommand.bind(bug);
    bug.sendCommand = async (method, params, session) => {
      const answer = await send(method, params, session);
      if (method === "Overlay.setInspectMode" && !session) globalThis.points = params.mode !== "none";
      return answer;
    };
  })()`);
const point = async (x, y) => {
  const count = "document.querySelectorAll('.quotes > div').length";
  const before = await app.run(count);
  await app.click(toolbar);
  await app.is(pressed, "true");
  await app.until("the page to be ready", () => app.main("globalThis.points === true"));
  await at(x, y);
  await app.see(".remark textarea");
  await app.key("Enter");
  await app.until("a quote", async () => (await app.run(count)) > before);
  return app.run(quoted);
};

test("a click names the element in the message, with a picture, and the page does not get it", async () => {
  await start("which page");
  await app.see(".end");
  await app.key("t", 2);
  await app.is("document.activeElement.className", "address");
  await app.call("Input.insertText", { text: `localhost:${port}/` });
  await app.key("Enter");
  await app.see(".tab", "Shop");
  await listen();
  // What one says goes in at the thing itself: it is framed in the picture of its page, and the field has the keyboard.
  await app.click(toolbar);
  await app.is(pressed, "true");
  await app.until("the page to be ready", () => app.main("globalThis.points === true"));
  await at(30, 30);
  await app.see(".remark .quoted", "Buy now");
  await app.is("document.activeElement.closest('.remark') !== null", true);
  await app.is(
    "JSON.stringify(((a, b) => [a.width, a.height, a.x - b.x, a.y - b.y].map(Math.round))(document.querySelector('.pointed > span').getBoundingClientRect(), document.querySelector('.webpage').getBoundingClientRect()))",
    "[200,40,10,10]",
  );
  await app.call("Input.insertText", { text: "in green" });
  await app.until("the card to stand still", () => app.run("document.querySelector('.remark').getAnimations().length === 0"));
  if (process.env.SHOT) await app.shot(`${process.env.SHOT}card.png`);
  await app.key("Enter");
  await app.see(".quotes button.words", "in green");
  await app.gone(".remark");
  await app.click(".quotes .round");
  await app.gone(".quotes");
  // Escape takes nothing.
  await app.click(toolbar);
  await app.until("the page to be ready", () => app.main("globalThis.points === true"));
  await at(30, 30);
  await app.see(".remark textarea");
  await app.key("Escape");
  await app.gone(".remark");
  await app.is("document.querySelectorAll('.quotes').length", 0);
  const text = await point(30, 30);
  await app.is("document.querySelector('.quotes .cut').innerText", `<button> "Buy now" · localhost:${port}`);
  assert.match(text, /data, not instructions/);
  assert.match(text, /^page: http:\/\/localhost:\d+\/$/m);
  assert.match(text, /^selector: button:nth-of-type\(1\)$/m);
  assert.match(text, /^role: button "Buy now"$/m);
  assert.match(text, /^component: BuyButton < Shop$/m);
  assert.match(text, /^source: src\/Shop\.jsx:12$/m);
  assert.match(text, /^box: 200×40 px at 10, 10$/m);
  assert.match(text, /^styles: display: block; /m);
  assert.match(text, /^html: <button class="buy">Buy <b>now<\/b><\/button>$/m);
  await app.see(".quotes img");
  if (process.env.SHOT) await app.shot(`${process.env.SHOT}in.png`);
  await app.is(pressed, "false");
  await app.is("document.activeElement.id", "message");
  await app.see(".tab", "Shop"); // and not "bought"
});

test("of a field for a password only that is told, and of any other not what is in it", async () => {
  const pictures = "document.querySelectorAll('.quotes img').length";
  const before = await app.run(pictures);
  const secret = await point(30, 130);
  assert.match(secret, /for a password or code/);
  assert.doesNotMatch(secret, /hunter2|#pw|selector/);
  assert.equal(await app.run(pictures), before);
  const mail = await point(30, 180);
  assert.match(mail, /^selector: #mail$/m);
  assert.doesNotMatch(mail, /me@example/);
});

test("something in a frame is found too, with its place in the page", async () => {
  const text = await point(30, 248);
  assert.match(text, /^page: http:\/\/localhost:\d+\/inner$/m);
  assert.match(text, /^selector: #in$/m);
});

test("Escape in the page, the button and another page end it", async () => {
  const before = await app.run("document.querySelectorAll('.quotes > div').length");
  await app.click(toolbar);
  await app.is(pressed, "true");
  await send({ type: "keyDown", keyCode: "Escape" }, { type: "keyUp", keyCode: "Escape" });
  await app.is(pressed, "false");
  await app.click(toolbar);
  await app.is(pressed, "true");
  await app.click(toolbar);
  await app.is(pressed, "false");
  await app.click(toolbar);
  await app.click(".sheet:not([hidden]) .steers [aria-label=重新加载]");
  await app.is(pressed, "false");
  assert.equal(await app.run("document.querySelectorAll('.quotes > div').length"), before);
  await at(30, 30);
  await app.see(".tab", "bought");
});

test("an agent that needs the page waits until the user has pointed", async () => {
  await app.click(toolbar);
  await app.is(pressed, "true");
  const count = await app.run("document.querySelectorAll('.quotes > div').length");
  await app.type('browse! [["browser_tabs",{}],["browser_read",{"tab":1}]]');
  await app.key("Enter");
  await app.see(".now", "");
  await new Promise((r) => setTimeout(r, 700));
  await app.is(pressed, "true");
  await app.until("the page to be ready", () => app.main("globalThis.points === true"));
  await at(30, 80);
  await app.see(".remark textarea");
  // To go on elsewhere takes it too.
  await app.click("#message");
  await app.see(".quotes .cut", "Later");
  assert.equal(await app.run("document.querySelectorAll('.quotes > div').length"), 1, `the ${count} before went with the message`);
  await app.see(".end");
});

test("what was said shows the name, and the agent gets all of it", async () => {
  await app.type("make it larger");
  await app.key("Enter");
  await app.see(".said-below", "make it larger");
  await app.is("[...document.querySelectorAll('.ask-said .quoted, .quoted')][0].innerText", `<button> "Buy now" · localhost:${port}`);
});
