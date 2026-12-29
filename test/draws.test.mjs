// The board in the window: drawn with the pointer and the keyboard, put into a message, and there again later.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const mouse = (type, x, y, more = {}) =>
  app.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...more });
/** From one place of the board to another, in px from its corner. */
async function drag(from, to, more) {
  const [x, y] = await app.run("(({ x, y }) => [x, y])(document.querySelector('.board').getBoundingClientRect())");
  await mouse("mousePressed", x + from[0], y + from[1], more);
  if (to)
    for (const by of [0.5, 1]) await mouse("mouseMoved", x + from[0] + (to[0] - from[0]) * by, y + from[1] + (to[1] - from[1]) * by, more);
  const end = to ?? from;
  await mouse("mouseReleased", x + end[0], y + end[1], more);
}
const text = (words) => app.call("Input.insertText", { text: words });
const count = (selector) =>
  `document.querySelectorAll('.board > svg ${selector === ".chosen" ? selector : `> g > :first-child ${selector}`}').length`;
/** The pane comes in from the side. */
const settled = () =>
  app.run(`new Promise((done) => {
    let was;
    const look = () => {
      const is = document.querySelector('.board').getBoundingClientRect();
      if (was && was.x === is.x && was.width === is.width) return done(true);
      was = is;
      setTimeout(look, 60);
    };
    look();
  })`);
const tool = (name) => app.click(`.board-tools [aria-label="${name}"]`);

test("boxes with words, an arrow that holds on to them, and back again", async () => {
  await start("which one");
  await app.see(".end");
  await app.click("header .aside");
  await app.click(".opener", "白板");
  await app.see(".board");
  await settled();
  await app.key("r");
  await drag([40, 60], [200, 130]);
  await app.is("document.activeElement.className", "writes in-box");
  await text("登录页");
  await app.key("Enter");
  await app.see(".board .a-box", "登录页");
  await app.key("r");
  await drag([260, 260]);
  await text("首页");
  await app.key("Enter");
  await app.is(count(".a-box"), 2);
  await app.key("a");
  await drag([120, 100], [260, 260]);
  await app.is(count(".an-arrow"), 1);
  assert.deepEqual(
    await app.run("['x','y','width','height'].map((n) => +document.querySelector('.a-box rect').getAttribute(n))"),
    [0, 20, 160, 70],
  );
  const way = "document.querySelector('.an-arrow path').getAttribute('d')";
  const was = await app.run(way);
  await drag([260, 260], [120, 300]);
  assert.notEqual(await app.run(way), was, "the arrow goes with the box");
  await app.key("z", 2);
  await app.is(way, was);
  await app.key("y", 2);
});

test("a sketch goes into the message by itself, as one picture, and the agent gets words with it", async () => {
  await app.see(".say .thumb");
  await app.is("document.querySelectorAll('.quotes, .say .thumb').length", 1);
  // Taken out nothing of it is left, until more is drawn.
  await app.click(".say .thumbs .round");
  await app.gone(".say .thumbs");
  await app.is("document.querySelector('.send').disabled", true);
  await app.run("document.querySelector('.board').focus()");
  await app.key("z", 2);
  await app.key("y", 2);
  await app.see(".say .thumb");
  await app.is("document.querySelectorAll('form .thumbs .thumb, .foot .thumbs .thumb').length", 1);
  await app.type("which one");
  await app.key("Enter");
  await app.gone(".say .thumbs");
  await app.is("[...document.querySelectorAll('.mine')].at(-1).innerText", "which one");
  await app.until("the end", () => app.run("document.querySelectorAll('.end').length === 2"));
  assert.equal(await app.run("document.querySelectorAll('.talk .thumb').length"), 1);
  const said = await app.run("document.querySelector('.talk').innerText");
  assert.doesNotMatch(said, /box1/, "the words for the agent are not shown");
});

test("lines by hand, a frame around several, and what is taken away takes its arrows along", async () => {
  await tool("画笔");
  await drag([40, 420], [120, 470]);
  await app.is(count(".a-pen"), 1);
  await tool("选择图形");
  await drag([20, 400], [330, 480]);
  await app.is(count(".chosen"), 1);
  await app.key("Delete");
  await app.is(count(".a-pen"), 0);
  await app.key("a", 2);
  await app.is(count(".chosen"), 3);
  await app.key("Escape");
  await drag([60, 80]);
  await app.is(count(".chosen"), 1);
  await app.key("Delete");
  await app.is(`[${count(".a-box")}, ${count(".an-arrow")}].join()`, "1,0");
  await app.key("z", 2);
  await app.is(`[${count(".a-box")}, ${count(".an-arrow")}].join()`, "2,1");
});

test("an empty text leaves nothing, and the board is kept with its conversation", async () => {
  await tool("文字");
  await drag([60, 500]);
  await app.is("document.activeElement.className", "writes in-text");
  await app.key("Escape");
  await app.is(count(".a-text"), 0);
  const kept = path.join(app.data, "boards");
  await app.until(
    "the file",
    () => fs.existsSync(kept) && fs.readdirSync(kept).some((f) => JSON.parse(fs.readFileSync(path.join(kept, f), "utf8")).length === 3),
  );
});

test("the board of a conversation that is opened again is there, all of it in sight", async () => {
  const far = [{ id: "box1", kind: "box", x: 4000, y: 4000, w: 200, h: 100, text: "从前" }];
  fs.writeFileSync(path.join(app.data, "boards", "s1.json"), JSON.stringify(far));
  await app.click("nav .row", "整理导入顺序");
  if (!(await app.run("!!document.querySelector('.begins .opener')"))) await app.click("header .aside");
  await app.click(".opener", "白板");
  await app.see(".board .a-box", "从前");
  await settled();
  const out = `(() => {
    const [a, b] = [".board .a-box", ".board"].map((s) => document.querySelector(s).getBoundingClientRect());
    return a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
  })()`;
  await app.is(out, true);
});

test("the agent draws too: in sight at once, one step to take back, and what the user moves stays the user's", async () => {
  await start(
    `browse! [["board_edit",{"shapes":[{"id":"api","kind":"box","x":0,"y":0,"text":"接口"},{"id":"db","kind":"box","x":0,"y":200,"text":"数据库"},{"id":"q","kind":"arrow","from":"api","to":"db"}]}]]`,
  );
  await app.see(".board .a-box", "数据库");
  await app.is(`[${count(".a-box")}, ${count(".an-arrow")}].join()`, "2,1");
  await app.see(".end");
  await app.see(".came", "画示意图");
  await settled();
  const top = "[...document.querySelectorAll('.board .a-box rect')].map((r) => +r.getAttribute('y')).join()";
  const [x, y] = await app.run(
    "(({ x, y, width, height }) => [x + width / 2, y + height / 2])(document.querySelector('.board .a-box rect').getBoundingClientRect())",
  );
  await mouse("mousePressed", x, y);
  await mouse("mouseMoved", x, y + 20);
  await app.is(top, "20,200");
  await mouse("mouseMoved", x, y + 40);
  await mouse("mouseReleased", x, y + 40);
  await app.is(top, "40,200");
  await app.type(
    'browse! [["board_edit",{"shapes":[{"id":"db","y":300}],"remove":["q"]}],["board_edit",{"shapes":[{"id":"x","kind":"arrow","from":"api","to":"nobody"}]}],["board_read",{}]]',
  );
  await app.key("Enter");
  await app.is(top, "40,300");
  await app.until("the end", () => app.run("document.querySelectorAll('.end').length === 2"));
  await app.is(count(".an-arrow"), 0);
  await app.run("document.querySelector('.board').focus()");
  await app.key("z", 2);
  await app.is(top, "40,200");
  await app.is(count(".an-arrow"), 1);
});

test("what was drawn before the first message is there for the agent, and a conversation without a name has a board too", async () => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  if (!(await app.run("!!document.querySelector('.begins .opener')"))) await app.click("header .aside");
  await app.click(".opener", "白板");
  await app.see(".board");
  await settled();
  await app.key("r");
  await drag([200, 200]);
  await text("草图");
  await app.key("Enter");
  await app.type('browse! [["board_read",{}],["board_edit",{"shapes":[{"id":"box1","text":"成图"}]}]]');
  await app.key("Enter");
  await app.see(".board .a-box", "成图");
  await app.is(count(".a-box"), 1);
});

test("what the agent draws out of sight is brought into it, but who then looks elsewhere is left there", async () => {
  const draws = (id, x) => start(`browse! [["board_edit",{"shapes":[{"id":"${id}","kind":"box","x":${x},"y":0,"text":"${id}"}]}]]`);
  await draws("one", 0);
  await app.see(".board .a-box", "one");
  await app.see(".end");
  const inside = `(() => {
    const b = document.querySelector(".board").getBoundingClientRect();
    return [...document.querySelectorAll(".board .a-box")].map((a) => a.getBoundingClientRect()).every((a) => a.left >= b.left && a.right <= b.right);
  })()`;
  await app.is(inside, true);
  await app.type('browse! [["board_edit",{"shapes":[{"id":"two","kind":"box","x":1500,"y":0,"text":"two"}]}]]');
  await app.key("Enter");
  await app.see(".board .a-box", "two");
  await app.is(inside, true);
  const [x, y] = await app.run(
    "(({ x, y, width, height }) => [x + width / 2, y + height / 2])(document.querySelector('.board').getBoundingClientRect())",
  );
  await app.call("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 2000, deltaY: 0 });
  await app.is(inside, false);
  await app.click(".tab, [role=tab]", "白板");
  await app.is(inside, false);
});

test("a page of the agent's is a real one that runs nothing on the board: it takes no pointer, and is in the picture", async () => {
  const html =
    "<style>:root{--c:rgb(200,30,90)}body{margin:0;background:var(--c);height:100vh}</style><script>parent.document.title='x'</script><h1>Board</h1>";
  await start(
    `browse! ${JSON.stringify([["board_edit", { shapes: [{ id: "home", kind: "page", w: 400, h: 300, text: "首页", html }] }]])}`,
  );
  await app.see(".board .page-name", "首页");
  await app.see(".end");
  await settled();
  await app.is(
    "(f => [f.sandbox.value, f.contentDocument.scripts.length, document.title === 'x'].join())(document.querySelector('.a-page iframe'))",
    "allow-same-origin,1,false",
  );
  const [x, y] = await app.run(
    "(({ x, y, width, height }) => [x + width / 2, y + height / 2])(document.querySelector('.a-page rect').getBoundingClientRect())",
  );
  const box0 = await app.run("(({ x, y }) => [x, y])(document.querySelector('.board').getBoundingClientRect())");
  // It moves like any shape, and its corner makes it larger.
  await mouse("mousePressed", x, y);
  await mouse("mouseMoved", x + 20, y + 30);
  await mouse("mouseReleased", x + 20, y + 30);
  const at = "['x','y','width','height'].map((n) => +document.querySelector('.a-page rect').getAttribute(n)).map(Math.round).join()";
  await app.is(`${at} !== "0,0,400,300"`, true);
  await app.is("document.querySelectorAll('.board .corner-of').length", 4);
  // By itself it fills the board, and Escape leads back.
  await app.click(".page-name [aria-label='单独查看 首页']");
  await app.see(".one-page .leads-back", "首页");
  await app.key("Escape");
  await app.gone(".one-page");
  // What the agent made it can read itself; once the user draws on it, its colour is in the picture that goes with the message.
  await app.is("document.querySelectorAll('.say .thumb').length", 0);
  await tool("画笔");
  await drag([x - box0[0], y - box0[1] + 40], [x - box0[0] + 40, y - box0[1] + 50]);
  await app.see("form .thumb img, .foot .thumb img");
  await app.is(
    `(async () => {
      const img = document.querySelector("form .thumb img, .foot .thumb img");
      await img.decode();
      const c = document.createElement("canvas");
      [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
      const on = c.getContext("2d");
      on.drawImage(img, 0, 0);
      return [...on.getImageData(c.width / 2, c.height / 2, 1, 1).data.slice(0, 3)].join();
    })()`,
    "200,30,90",
  );
});

test("a page that is changed after it was seen is there again, also beside another one", async () => {
  const page = (id, x) => ({ id, kind: "page", x, y: 0, w: 300, h: 200, text: id, html: "<style>body{background:rgb(1,2,3)}</style>" });
  const calls = [
    ["board_edit", { shapes: [page("left", 3000)] }],
    ["board_edit", { shapes: [page("right", 3400)] }],
    ["board_read", { page: "left" }],
    ["board_edit", { shapes: [{ id: "left", replace: [{ old: "1,2,3", new: "250,120,40" }] }] }],
  ];
  await start(`browse! ${JSON.stringify(calls)}`);
  await app.see(".end");
  await settled();
  const clip = await app.run(
    "(({ x, y }) => ({ x: x + 20, y: y + 20, width: 4, height: 4, scale: 1 }))(document.querySelector('iframe[title=left]').getBoundingClientRect())",
  );
  const { data, result } = await app.call("Page.captureScreenshot", { format: "png", clip });
  const colour = await app.run(`(async () => {
    const image = new Image();
    image.src = "data:image/png;base64,${data ?? result.data}";
    await image.decode();
    const on = document.createElement("canvas").getContext("2d");
    on.drawImage(image, 0, 0);
    return [...on.getImageData(1, 1, 1, 1).data].slice(0, 3).join();
  })()`);
  assert.equal(colour, "250,120,40");
  // What was done on the board is seen there: the rows open only where there is a picture.
  await app.run("[...document.querySelectorAll('.talk button.step, .talk .step[aria-expanded]')].at(-1)?.click()");
  await app.is("[...document.querySelectorAll('.talk .output')].some((e) => e.textContent.includes('characters of HTML'))", false);
});

test("what was drawn is in the conversation as one card, which leads to the board, as its steps and the overview do", async () => {
  const page = (id, x) => ({ id, kind: "page", x, y: 6000, w: 300, h: 200, text: id, html: "<p>x</p>" });
  await start(
    `browse! ${JSON.stringify([
      ["board_edit", { shapes: [page("one", 0)] }],
      ["board_edit", { shapes: [page("two", 400)] }],
    ])}`,
  );
  await app.see(".end");
  const card = "[...document.querySelectorAll('.item')].at(-1).querySelectorAll('.drew')";
  await app.is(`${card}.length`, 1);
  await app.is(`[...${card}[0].querySelectorAll('.small-page')].map((e) => e.ariaLabel).join()`, "one,two");
  // It is as wide as what is in it, and lower than two lines of text and its edge.
  await app.is(
    `((e) => e.getBoundingClientRect().right - e.lastElementChild.getBoundingClientRect().right < 10 && e.offsetHeight < 70)(${card}[0])`,
    true,
  );
  const away = async () => {
    await app.click("[aria-label='关闭 白板'], .tab[data-on] [aria-label^=关闭]");
    await app.gone(".board");
  };
  for (const way of ["'.to-board'", "'.small-page'"]) {
    await away();
    await app.run(`[...document.querySelectorAll(${way})].at(-1).click()`);
    await app.see(".board .page-name", "two");
  }
});
