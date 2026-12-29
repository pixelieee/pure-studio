// A page right on the board: a part of it is clicked on, spoken of and changed, and it runs where it is.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const CSS =
  "<style>body{margin:0;padding:20px;background:#fff}.card{padding:16px;margin:0 0 20px}b,span{display:block;height:24px}button{width:200px;height:60px}</style>";
const page = (id, x, more = "") => ({
  id,
  kind: "page",
  x,
  y: 0,
  w: 500,
  h: 400,
  text: `Page ${id}`,
  html: `${CSS}<div class="card"><b>Sort ${id}</b><span>today</span></div><button onclick="this.textContent = 'did it'">Add</button>${more}`,
});
const mouse = (type, x, y, more = {}) =>
  app.call("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: type === "mouseMoved" ? "none" : "left",
    buttons: type === "mousePressed" ? 1 : 0,
    clickCount: 1,
    ...more,
  });
const click = async ([x, y]) => {
  await mouse("mouseMoved", x, y);
  await mouse("mousePressed", x, y);
  await mouse("mouseReleased", x, y);
};
const frame = (id) => `document.querySelector('.a-page iframe[title="Page ${id}"]')`;
/** The middle of a part of a page, in the window. */
const middle = (id, part) =>
  app.run(`(() => {
    const [f, k] = [${frame(id)}, ${frame(id)}.getBoundingClientRect().width / 500];
    const [on, e] = [f.getBoundingClientRect(), f.contentDocument.querySelector('${part}').getBoundingClientRect()];
    return [on.x + (e.x + e.width / 2) * k, on.y + (e.y + e.height / 2) * k];
  })()`);
const box = (of) =>
  app.run(
    `(({ x, y, width, height }) => ({ x, y, width, height }))(document.querySelector(${JSON.stringify(of)}).getBoundingClientRect())`,
  );
const write = (words) => app.call("Input.insertText", { text: words });
const said = "document.querySelector('.the-part > i') === null";

test("a part of a page is clicked on: what is said about it goes with the message, and its words are changed", async () => {
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: [page("one", 0), page("two", 560)] }]])}`);
  await app.see(".end");
  await app.until("the page to be there", () => app.run(`!!${frame("one")}?.contentDocument?.querySelector('b')`));
  // Pointing at it shows what a click would take.
  await mouse("mouseMoved", ...(await middle("one", "b")));
  await app.see(".near-part");
  await click(await middle("one", "b"));
  await app.see(".the-part > i");
  const [line, words] = [await box(".the-part > i"), await middle("one", "b")];
  assert.ok(Math.abs(line.x + line.width / 2 - words[0]) < 1 && Math.abs(line.y + line.height / 2 - words[1]) < 1, "around it");
  await app.click(".part-acts button", "选中外层");
  await app.until("what it is in", async () => (await box(".the-part > i")).height > line.height * 1.5);
  await app.click(".part-acts button", "添加评论");
  await app.is("document.activeElement.closest('.remark') !== null", true);
  await write("taller");
  await app.key("Enter");
  await app.see(".quotes", "Page one · Sort one today");
  await app.see(".quotes", "taller");
  await app.see(".quotes img");
  await app.is(said, true);
  await app.is("document.activeElement.id", "message");
  // Its words are written over right there, as one step that can be taken back.
  await click(await middle("one", "b"));
  await app.click(".part-acts button", "编辑文字");
  await app.is("document.activeElement.className", "part-words");
  await write("Renamed");
  await app.key("Enter");
  const title = `${frame("one")}?.contentDocument?.querySelector('b')?.textContent`;
  await app.is(title, "Renamed");
  await app.see(".the-part > i");
  await app.click(".board-tools [aria-label='撤销']");
  await app.is(title, "Sort one");
  await click(await middle("one", "b"));
  await app.click(".part-acts button", "删除");
  await app.is(`${frame("one")}?.contentDocument?.querySelector('b') === null`, true);
  await app.is("document.querySelectorAll('.a-page').length", 2);
  // What is said is of the part, for the agent as well.
  await app.type("which");
  await app.key("Enter");
  await app.see(".mine, .item", "taller");
});

test("a page runs where it is, begins again and ends; a link in it shows the other one in its place", async () => {
  await app.run("window.felt = ''; addEventListener('message', (e) => e.data.feels && (felt = e.data.feels))");
  // A page that is shown is not at once one that the mouse gets to, and a click before that is lost.
  const link = (to, name) =>
    `<a href="#${to}" style="position:absolute;left:0;top:300px;width:300px;height:80px">${to}</a><script>addEventListener("mousemove", () => parent.postMessage({ feels: "${name}" }, "*"))</script>`;
  await start(
    `browse! ${JSON.stringify([["board_edit", { shapes: [page("home", 0, link("more", "home")), page("more", 560, link("home", "more"))] }]])}`,
  );
  await app.see(".end");
  const at = async (id, x, y) => {
    const f = await app.run(`(({ x, y, width }) => [x, y, width / 500])(${frame(id)}.getBoundingClientRect())`);
    return [f[0] + x * f[2], f[1] + y * f[2]];
  };
  await app.click(".page-name [aria-label='运行页面 Page home']");
  await app.see("iframe.works[title='Page home']");
  await app.is("document.querySelectorAll('.page-head').length", 0);
  // It is out of the window's reach now, and has the pointer.
  await app.is(`${frame("home")}.contentDocument`, null);
  // While it is loaded a double click may still reach the board: what runs goes on, right there.
  await app.run(`((f, { x, y }) => f.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: x + 9, clientY: y + 9 })))(
    document.querySelector("iframe.works"), document.querySelector("iframe.works").getBoundingClientRect())`);
  await app.run("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  await app.is("[document.querySelectorAll('iframe.works').length, document.querySelectorAll('.page-head').length].join()", "1,0");
  const address = `${frame("home")}?.getAttribute('src')`;
  const first = await app.run(address);
  await app.click(".page-name [aria-label='重新运行 Page home']");
  await app.until("another start", async () => ![first, undefined, null].includes(await app.run(address)));
  const shown = `[...document.querySelectorAll("iframe.works")].filter((f) => f.checkVisibility({ visibilityProperty: true })).map((f) => f.closest("foreignObject").id + ": " + f.title).join()`;
  const place = await at("home", 100, 340);
  const from = await app.run("document.querySelector('.board > svg g').getAttribute('transform')");
  const follow = async (name) => {
    await app.run("felt = ''");
    for (let i = 0; (await app.run("felt")) !== name; i = 1 - i)
      await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: place[0] + i, y: place[1] });
    await click(place);
  };
  await follow("home");
  await app.is(shown, "page of home: Page more");
  await app.see(".page-name[data-of=home] .cut", "Page more");
  // The board stays where it is, the other page's own place is as it was, and the first one goes on behind it.
  await app.is("document.querySelector('.board > svg g').getAttribute('transform')", from);
  await app.is("document.querySelectorAll('.page-name[data-of=more] [aria-label^=停止]').length", 0);
  const before = await app.run(address);
  await follow("more");
  await app.is(shown, "page of home: Page home");
  await app.is(address, before);
  // The button above it leads back as well.
  await follow("home");
  await app.is(shown, "page of home: Page more");
  await app.click(".page-name [aria-label='返回 Page home']");
  await app.is(shown, "page of home: Page home");
  await app.is("document.querySelectorAll('.page-name [aria-label^=返回]').length", 0);
  await app.click(".page-name [aria-label='停止 Page home']");
  await app.gone("iframe.works");
  // One is picked from the list, and seen by itself.
  await app.click(".board-tools [aria-label='选择要运行的页面']");
  await app.click(".board-tools .menu .entry", "Page more");
  await app.see(".page-head .leads-back", "Page more");
  await app.click(".leads-back");
  await app.gone(".page-head");
});

test("what a page is saved as: the menu is under its button, and the web page is the HTML as it is", async () => {
  await app.click(".page-name [aria-label='保存 Page home']");
  await app.see(".page-name .menu:popover-open");
  const [menu, button] = [await box(".page-name .menu:popover-open"), await box(".page-name [aria-label='保存 Page home']")];
  assert.ok(
    Math.abs(menu.y + menu.height - button.y) < 12 && menu.x < button.x + button.width && menu.x + menu.width > button.x,
    `it is beside it: ${JSON.stringify([menu, button])}`,
  );
  await app.run(
    `window.saved = []; window.before = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { saved.push([this.download, this.href]); }`,
  );
  await app.click(".page-name .menu:popover-open .entry", "HTML");
  await app.is("saved[0]?.[0]", "Page home.html");
  assert.match(decodeURIComponent(await app.run("saved[0][1]")), /^data:text\/html;charset=utf-8,<style>.*<b>Sort home<\/b>/);
  await app.click(".page-name [aria-label='保存 Page home']");
  await app.click(".page-name .menu:popover-open .entry", "PNG 2×");
  await app.is("saved[1]?.[0]", "Page home@2x.png");
  await app.is("(async () => { const i = new Image(); i.src = saved[1][1]; await i.decode(); return i.naturalWidth; })()", 1000);
});

test("what was saved is said by its name, with a way to where it is", async () => {
  await app.run(
    `(() => { const a = document.createElement("a"); a.href = "data:text/plain,x"; a.download = "a page.html"; before.call(a); })()`,
  );
  await app.see(".copied", "已保存 a page.html");
  await app.click(".copied button", "在文件夹中显示");
  await app.gone(".copied p");
});

test("pages stand in rows, and over the whole width the board has the height of the window and is drawn larger", async () => {
  const some = Array.from({ length: 4 }, (_, i) => ({ ...page(`p${i}`, 0), w: 1280, h: 800 }));
  await start(`browse! ${JSON.stringify(some.map((s) => ["board_edit", { shapes: [s] }]))}`);
  await app.see(".end");
  await app.until("the pages to be there", () => app.run(`!!${frame("p3")}?.contentDocument?.querySelector('b')`));
  const at = async (id) => app.run(`(({ x, y, width }) => [x, y, width])(${frame(id)}.getBoundingClientRect())`);
  const [a, b, d] = [await at("p0"), await at("p1"), await at("p3")];
  assert.ok(b[0] > a[0] + a[2] && Math.abs(b[1] - a[1]) < 1, "beside it");
  assert.ok(d[1] > a[1] + a[2] / 2 && Math.abs(d[0] - a[0]) < 1, "the fourth is in the next row");
  await app.click(".widen");
  await app.until("the pages drawn larger", async () => (await at("p0"))[2] > a[2] * 1.2);
  await app.is("document.getElementById('message').offsetHeight", 0);
  await app.key("l", 2);
  await app.is("document.activeElement.id", "message");
});

test("to browse picks nothing: the board is moved, and a page that can be used is used, until another tool is taken", async () => {
  await start(`browse! ${JSON.stringify([["board_edit", { shapes: [page("one", 0), { ...page("rest", 560), html: "<b>Still</b>" }] }]])}`);
  await app.see(".end");
  await app.until("the pages to be there", () => app.run(`!!${frame("rest")}?.contentDocument?.querySelector('b')`));
  const tool = (name) => app.click(`.board-tools [aria-label='${name}']`);
  await tool("浏览");
  const marks = "document.querySelectorAll('.board .chosen, .near-part, .the-part, .board .frame').length";
  const still = await middle("rest", "b");
  await click(still);
  await app.is(marks, 0);
  await app.is("document.querySelectorAll('iframe.works').length", 0);
  // Over a page, and over nothing, it is the board that moves; the page stays where it is on it.
  const was = await box(".a-page iframe[title='Page rest']");
  await mouse("mousePressed", ...still);
  await mouse("mouseMoved", still[0] + 30, still[1] + 40, { button: "left", buttons: 1 });
  await app.is(marks, 0);
  await mouse("mouseReleased", still[0] + 30, still[1] + 40);
  const is = await box(".a-page iframe[title='Page rest']");
  assert.deepEqual([is.x - was.x, is.y - was.y].map(Math.round), [30, 40]);
  // Nothing on it was changed by that.
  await app.is("document.querySelector('.board-tools [aria-label=\"撤销\"]').disabled", true);
  await app.key("Escape");
  await app.is("document.querySelector('.board-tools [aria-label=\"浏览\"]').ariaPressed", "true");
  const button = await middle("one", "button");
  await click(button);
  await app.see("iframe.works[title='Page one']");
  await app.is(marks, 0);
  await app.key("v");
  await click(await middle("rest", "b"));
  await app.see(".the-part > i");
});
