// What is said in a conversation, and the questions it asks.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

test("selected words go out with the comment written beside them", async () => {
  await start("which to quote");
  await app.see(".end");
  const select = () =>
    app.run("getSelection().selectAllChildren(document.querySelector('.prose p')); document.dispatchEvent(new PointerEvent('pointerup'))");
  await select();
  await app.click(".quote", "评论");
  await app.see(".remark textarea");
  await app.is("CSS.highlights.has('quoting') && document.activeElement.closest('.remark') !== null", true);
  await app.type("is this right?");
  await app.key("Enter");
  await app.gone(".remark");
  await app.see(".quotes .cut", "fake-1");
  await app.see(".quotes .words", "is this right?");
  // The comment stands beside what it is about, in one row.
  const top = (sel) => `Math.round(document.querySelector("${sel}").getBoundingClientRect().top)`;
  assert.equal(await app.run(`${top(".quotes .words")} - ${top(".quotes .cut")}`), 0);
  // Escape leaves without a quote.
  await select();
  await app.click(".quote", "评论");
  await app.key("Escape");
  await app.gone(".remark");
  await app.is("document.querySelectorAll('.quotes > div').length", 1);
  // The comment can be written anew.
  await app.click(".quotes .words");
  await app.see(".quotes textarea");
  await app.type(" really?");
  await app.key("Enter");
  await app.see(".quotes .words", "is this right? really?");
  await app.is("document.activeElement.id", "message");
  // Escape leaves the words as they were, and to go on elsewhere takes them.
  await app.click(".quotes .words");
  await app.type(" no");
  await app.key("Escape");
  await app.is("document.querySelector('.quotes .words').innerText", "is this right? really?");
  await app.click(".quotes .words");
  await app.type(" yes");
  await app.run("document.getElementById('message').focus()");
  await app.see(".quotes button.words", "is this right? really? yes");
  await app.type("which again");
  await app.key("Enter");
  await app.gone(".quotes");
  await app.see(".mine .quoted", "fake-1");
  await app.see(".mine", "is this right? really?");
  await app.see(".mine", "which again");
});

test("who scrolled away finds back to the end, and is taken there by a message of their own", async () => {
  await start("long");
  await app.see(".end");
  await app.is("document.querySelector('.talk').scrollHeight > 50000", true);
  const end = "(b => b.scrollHeight - b.scrollTop - b.clientHeight < 60)(document.querySelector('.talk'))";
  await app.is(end, true);
  await app.run("document.querySelector('.talk').scrollTop = 0");
  await app.click(".newest");
  await app.gone(".newest");
  await app.is(end, true);
  await app.run("document.querySelector('.talk').scrollTop = 0");
  await app.see(".newest");
  await app.type("which came next");
  await app.key("Enter");
  await app.gone(".newest");
  await app.is(end, true);
});

test("what gets its height late does not leave the reader short of the end, and what they open does not move the page", async () => {
  await start("which end");
  await app.see(".end");
  const end = "(b => b.scrollHeight - b.scrollTop - b.clientHeight < 2)(document.querySelector('.talk'))";
  const grow = (px) => `document.querySelector('.item:last-of-type').style.paddingBottom = '${px}px'`;
  await app.run(grow(1500));
  await app.is(end, true);
  // A scroll that is told only after the page has grown is not one of the reader's.
  await app.run(`${grow(3000)}; document.querySelector('.talk').dispatchEvent(new Event('scroll'))`);
  await app.is(end, true);
  await app.run("document.querySelector('.talk').scrollTop -= 400");
  await app.see(".newest");
  await app.run(grow(4000));
  await app.see(".newest");
  await app.is(end, false);
  await app.click(".newest");
  await app.is(end, true);
  const top = await app.run(
    `document.querySelector('.item').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); ${grow(5000)}; document.querySelector('.talk').scrollTop`,
  );
  await app.run("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  await app.is("document.querySelector('.talk').scrollTop", top);
});

test("a half-written comment waits with its task", async () => {
  await start("which to go on with");
  await app.see(".end");
  await app.run(
    "getSelection().selectAllChildren(document.querySelector('.prose p')); document.dispatchEvent(new PointerEvent('pointerup'))",
  );
  await app.click(".quote", "评论");
  await app.type("half");
  await app.key("n", 2);
  await app.gone(".remark");
  await app.key("ArrowLeft", 1);
  await app.see(".quotes .words", "half");
  await app.click(".quotes .round");
  await app.gone(".quotes");
});

test("pasted pictures go out with the message and are shown, a tool's too", async () => {
  await app.key("n", 2);
  await app.see(".pick", "fake-1");
  await app.run(`(async () => {
    const canvas = new OffscreenCanvas(2400, 1200);
    canvas.getContext("2d").fillRect(0, 0, 900, 900);
    const files = new DataTransfer();
    for (const n of [1, 2]) files.items.add(new File([await canvas.convertToBlob()], n + ".png", { type: "image/png" }));
    files.items.add(new File(["x"], "broken.png", { type: "image/png" }));
    document.querySelector("textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: files, bubbles: true, cancelable: true }));
  })()`);
  await app.see(".say .thumb + dialog + .round");
  await app.is("document.querySelectorAll('.say .thumb').length", 2);
  await app.click(".say .thumbs .round");
  await app.type("shot");
  await app.key("Enter");
  await app.see(".item > .thumbs .thumb");
  await app.gone(".say .thumb");
  await app.see(".prose", "截好了");
  // Larger than a model looks at: it was made smaller.
  await app.is("document.querySelector('.item > .thumbs img').naturalWidth", 2000);
  await app.click(".item .thumb");
  await app.see("dialog.whole[open] img");
  await app.click("dialog.whole[open] [aria-label^='关闭']");
  await app.gone("dialog.whole[open]");
  await app.click(".item:last-child .step .over");
  await app.see(".opened .thumb");
});

test("below an answer stands when it came, and how long it took when nothing above says so", async () => {
  await start("which time");
  await app.see(".end");
  assert.match(await app.run("document.querySelector('.end time').textContent"), /^\d\d:\d\d$/);
  await app.see(".end span", "用时 1 秒");
});

test("a question is answered with its buttons and their keys: for good, or no with what to do instead", async () => {
  await start("修一下别的");
  await app.see(".ask .once:focus", "允许一次");
  await app.is("document.querySelector('.ask .no').textContent", "拒绝");
  await app.key("ArrowRight");
  await app.see(".ask .other-yes:focus");
  await app.click(".ask .other-yes");
  await app.see(".menu:popover-open small", "npm test");
  await app.click(".menu .entry", "本任务内始终允许");
  await app.see(".prose", "以后不再问");
  await app.is("document.activeElement.id", "message");
  await start("再修一下");
  await app.click(".ask .no");
  await app.see(".ask input:focus");
  await app.call("Input.insertText", { text: "先别跑测试" });
  await app.key("Enter");
  await app.see(".prose", "好，没有运行。先别跑测试");
  await app.see(".step .fate", "已拒绝");
  const fate = "[...document.querySelectorAll('.step .fate')].at(-1)";
  await app.run(`${fate}.parentElement.querySelector('.cut').textContent = 'a long command '.repeat(40)`);
  assert.ok((await app.run(`${fate}.getBoundingClientRect().height`)) < 30, "it stays on one line beside a long command");
  // What is being written is not taken for an answer.
  await start("写到一半");
  await app.see(".ask .once:focus");
  await app.key("x");
  await app.is("document.activeElement.id", "message");
  await app.click(".ask .once");
  await app.gone(".ask");
});

test("a file that is written anew is shown by what is other in it, a new one whole", async () => {
  await start("rewrite, not there yet");
  await app.is("document.querySelectorAll('.ask .add').length", 41);
  await app.click(".ask .once");
  await app.gone(".ask");
  fs.mkdirSync(path.join(project, "src"), { recursive: true });
  const file = path.join(project, "src/tax.mjs");
  fs.writeFileSync(file, Array.from({ length: 40 }, (_, i) => `line ${i}\r\n`).join(""));
  try {
    await start("rewrite, as it is there");
    await app.see(".ask .del", "line 9");
    const rows = "[...document.querySelectorAll('.ask .change tr:is(.add, .del, .gap)')].map(r => r.textContent).join('|')";
    await app.is(rows, "6 行未改动|10−line 9|10+line 9, new|24 行未改动|41+and one more");
    await app.click(".ask .once");
    await app.gone(".ask");
  } finally {
    fs.rmSync(file);
  }
});

test("who comes back to a conversation finds the place where they left it, and its end when they were there", async () => {
  await start("long");
  await app.see(".end");
  // The words at the top of the view: heights are not all known before something is seen.
  const top = `(() => {
    const y = document.querySelector(".talk").getBoundingClientRect().top;
    const it = [...document.querySelectorAll(".prose p")].find((p) => p.getBoundingClientRect().bottom > y + 1);
    return it.textContent + Math.round(it.getBoundingClientRect().top - y);
  })()`;
  const frames = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))";
  await app.run("(() => { const b = document.querySelector('.talk'); b.scrollTop = b.scrollHeight / 2; })()");
  await app.run(frames);
  const left = await app.run(top);
  await app.key(",", 2);
  await app.see(".prefs h1", "通用");
  await app.click(".prefs > div > .round");
  await app.is(top, left);
  await app.see(".newest");
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  await app.key("ArrowLeft", 1);
  await app.is(top, left);
  await app.click(".newest");
  const end = "(b => b.scrollHeight - b.scrollTop - b.clientHeight < 2)(document.querySelector('.talk'))";
  await app.is(end, true);
  await app.gone(".newest");
  await app.key(",", 2);
  await app.click(".prefs > div > .round");
  await app.is(end, true);
});

test("Ctrl+F finds words in the conversation, goes from place to place, and Escape closes it without stopping the task", async () => {
  await start("long");
  await app.see(".end");
  const shown = `(() => {
    const [here] = CSS.highlights.get("here") ?? [];
    const box = document.querySelector(".talk").getBoundingClientRect(), at = here?.getBoundingClientRect();
    return here && at.top > box.top && at.bottom < box.bottom ? here.startContainer.parentElement.closest("p").textContent : "";
  })()`;
  await app.key("f", 2);
  await app.is("document.activeElement.id", "within");
  // Half of it is bold in the text.
  await app.call("Input.insertText", { text: "一行 重点 和" });
  await app.see(".within .tally", "/2000");
  const first = Number.parseInt(await app.run("document.querySelector('.within .tally').textContent"), 10);
  assert.ok(first > 1900, "it begins with what is on screen");
  await app.is(shown, `第 ${first - 1} 段：一行 重点 和 code。`);
  // All of them are above: the last one is shown, and after it comes the first.
  await app.run("document.querySelector('#within').select()");
  await app.call("Input.insertText", { text: "00 段" });
  await app.see(".within .tally", "19/19");
  await app.is(shown, "第 1900 段：一行 重点 和 code。");
  await app.key("Enter");
  await app.see(".within .tally", "1/19");
  await app.is(shown, "第 100 段：一行 重点 和 code。");
  await app.key("Enter", 8);
  await app.see(".within .tally", "19/19");
  await app.run("document.querySelector('#within').select()");
  await app.call("Input.insertText", { text: "第 1000 段" });
  await app.see(".within .tally", "1/1");
  await app.is(shown, "第 1000 段：一行 重点 和 code。");
  await app.run("document.querySelector('#within').select()");
  await app.call("Input.insertText", { text: "nowhere" });
  await app.see(".within .tally", "没有结果");
  await app.is("CSS.highlights.has('here')", false);
  await app.key("Escape");
  await app.gone(".within");
  await app.is("document.activeElement.id", "message");
  await start("wait here");
  await app.key("f", 2);
  await app.run("document.getElementById('message').focus()");
  await app.key("Escape");
  await app.gone(".within");
  await app.see("[aria-label='停止']");
  await app.key("Escape");
  await app.gone("[aria-label='停止']");
});

test("steps on two files of one name say where each lies", async () => {
  await start("twins");
  await app.see(".prose", "看完了。");
  await app.click(".run > .step");
  await app.is(
    '[...document.querySelectorAll(".run .opened .link")].map((e) => e.textContent).join()',
    "src/index.ts,test/index.ts,config.ts",
  );
  // What was read is the file with its numbers, in colour.
  await app.click(".run .opened [aria-expanded=false]");
  await app.is("[...document.querySelectorAll('.run .change td')].map((e) => e.textContent).join()", "9,,const a = 1;");
  await app.see(".run .change .c-word", "const");
  await app.see(".run .change p", "后面还有 3 行");
});

test("of a file that can't be compared the card says that it is covered, and names one outside the project first", async () => {
  fs.mkdirSync(path.join(project, "src"), { recursive: true });
  const file = path.join(project, "src/blob.bin");
  fs.writeFileSync(file, Buffer.from([1, 0, 2, 0]));
  try {
    await start("rewrite in src/blob.bin");
    await app.see(".ask .replaced", "会覆盖原来的内容");
    await app.click(".ask .once");
    await app.gone(".ask");
  } finally {
    fs.rmSync(file);
  }
  const far =
    process.platform === "win32"
      ? "C:\\a\\a-folder-with-many-letters\\and-one-below-it\\notes\\tax.mjs"
      : "/a/a-folder-with-many-letters/and-one-below-it/notes/tax.mjs";
  await start(`rewrite in ${far}`);
  await app.see(".ask .file-row .base", "tax.mjs");
  await app.see(".ask .replaced", "项目外的文件，已有的内容会被覆盖");
  await app.gone(".ask .file-row .link");
  await app.click(".ask .once");
  await app.gone(".ask");
});

test("the card shows what an edit would change, and a long command stays in it", async () => {
  await start("change it");
  await app.see(".ask .del", "return items.length");
  assert.match(await app.run("document.activeElement.className"), /once/); // Enter answers, it does not open the file
  await app.see(".ask .add", "items.reduce");
  await app.is("document.querySelectorAll('.ask .same').length", 2);
  await app.click(".ask .other-yes");
  await app.see(".menu:popover-open .entry", "本任务内始终允许修改文件");
  await app.key("Escape");
  await app.click(".ask .once");
  await app.gone(".ask");
  for (const [text, always] of [
    ["chain", "本任务内始终允许这条命令"],
    ["chain, in parts", "git diff, echo, cat"],
  ]) {
    await start(text);
    await app.click(".ask .other-yes");
    await app.see(".menu:popover-open .entry", always);
    await app.see(".ask .what .c-number", "--version");
    assert.deepEqual(
      await app.run(
        "[...document.querySelectorAll('.ask .what, .menu:popover-open .entry, .ask .buttons')].map(e => e.getBoundingClientRect()).map(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth)",
      ),
      [true, true, true],
    );
    await app.key("Escape");
    await app.click(".ask .once");
    await app.gone(".ask");
  }
});

test("the line of a running task opens to the steps since the agent's last words, and closes again", async () => {
  await start("steps");
  await app.see(".now", "npm test");
  await app.click(".now");
  await app.is('[...document.querySelectorAll(".sofar .step")].map((e) => e.textContent).join()', "运行npm test");
  await app.see(".came .step", "config.ts"); // it has a line of its own
  await app.click(".sofar .over");
  await app.see(".sofar .typed", "npm test");
  await app.see(".sofar .how", "运行中");
  await app.click(".now");
  await app.gone(".sofar");
  await app.key("Escape");
  await app.see(".item:last-child .note", "已停止");
});

test("what the agent thinks at this moment is one line, which opens and closes from the first word on", async () => {
  await start("think in code");
  await app.see(".now:enabled", "思考中");
  await app.gone(".going .thought");
  await app.is("document.querySelector('.going').getBoundingClientRect().height < 40", true);
  await app.click(".now");
  // A thought is a row of its own, with its first words, also when it is the only one.
  await app.see(".sofar .step", "思考");
  assert.equal(await app.run("!!document.querySelector('.sofar .thought')"), false);
  await app.click(".sofar .step", "思考");
  // Then all of it stands on the page: nothing is cut off, and nothing scrolls in it.
  await app.see(".sofar .thought", "配置坏了就启动不了");
  await app.see(".sofar .thought", "缺字段的情况也要管");
  await app.is("(e => e.scrollHeight <= e.clientHeight)(document.querySelector('.sofar .thought'))", true);
  // Code in it is a part of the thought: nothing in a colour of its own.
  await app.see(".sofar .thought pre", "搜索任务");
  await app.is(
    "new Set([...document.querySelectorAll('.sofar .thought pre, .sofar .thought pre *')].map((e) => getComputedStyle(e).color)).size",
    1,
  );
  await app.click(".now");
  await app.gone(".sofar");
  await app.key("Escape");
  await app.see(".item:last-child .note", "已停止");
});

test("commands go by what they are for, and the steps of what is done on the list go above it", async () => {
  await start("silent");
  await app.see(".now", "跑解析器的测试");
  // The first step of the list is done: one line, above the list. What goes on is not in it.
  await app.is('document.querySelectorAll(".came .run").length', 1);
  await app.is(
    'document.querySelector(".came").getBoundingClientRect().bottom <= document.querySelector(".tray .plan").getBoundingClientRect().top',
    true,
  );
  await app.click(".came .run > .step");
  await app.is(
    '[...document.querySelectorAll(".came .boxed .step")].map((e) => e.textContent).join()',
    "看看项目里有什么,读取config.ts,找出读配置的地方",
  );
  await app.click(".came .boxed .over");
  await app.see(".came .typed", "ls -la");
  await app.see(".came .bare", "package.json");
  await app.click(".now");
  await app.is('[...document.querySelectorAll(".sofar .step")].map((e) => e.textContent).join()', "看看坏文件时会怎样,跑解析器的测试");
  // All of it stands on the page: no second thing to scroll.
  await app.is('getComputedStyle(document.querySelector(".sofar")).overflowY', "visible");
  await app.key("Escape");
  await app.see(".item:last-child .note", "已停止");
  await app.is('document.querySelectorAll(".item:last-child .came .run").length', 2);
  await app.see(".item:last-child .came .boxed", "看看坏文件时会怎样"); // it was open and stays so
});

test("a model that is chosen while a task runs is used from the next turn on", async () => {
  await start("wait");
  await app.see(".now", "npm test");
  await app.click(".pick.gives", "fake-1");
  await app.click(".gives + .menu .entry", "Fake 2");
  await app.see(".pick.gives", "fake-2");
  await app.see(".pick.gives", "下一轮生效");
  await app.key("Escape");
  await app.see(".item:last-child .note", "已停止");
  await app.gone(".pick.gives", "下一轮生效");
  await app.type("which one");
  await app.key("Enter");
  await app.see(".item:last-child .prose", "fake-2");
});

test("what the user opened while a task ran stays open when it is over", async () => {
  await start("看一眼");
  await app.see(".ask .once");
  await app.click(".run > .step", "config.ts");
  await app.see(".run > .grow .step", "config.ts");
  await app.click(".ask .once");
  await app.see(".item:last-child .end");
  await app.see(".item:last-child .run > .step[aria-expanded=true]");
});

test("what shows nothing in a command is written out before it is allowed", async () => {
  await start("unseen");
  await app.see(".ask .what");
  await app.is("document.querySelector('.ask .what').textContent", "npm test\\u{3164}\\u{202e}; rm x\nls");
  // What it is for is the model's word, so it stands beside the command, not in its place.
  await app.is("[...document.querySelectorAll('.ask .rest > *')].map((e) => e.textContent)", ["用途跑测试\\u{202e}"]);
  await app.click(".ask .once");
  await app.gone(".ask");
});

test("a command that goes on beside the task says so before it is allowed", async () => {
  const rows = "[...document.querySelectorAll('.ask .rest > *')].map((e) => e.textContent)";
  for (const [words, way] of [
    ["ask beside", "在后台运行，任务会等它结束"],
    ["ask beside serve", "作为服务运行，任务结束后继续运行"],
  ]) {
    await start(words);
    await app.see(".ask h2", "允许在后台运行这条命令吗？");
    await app.is(rows, [`运行方式${way}`, "时限10 分钟"]);
    await app.click(".ask .once");
    await app.gone(".ask");
  }
});

test("the rail leads back to what was said, in a conversation of any length", async () => {
  await app.click("nav .row", "新任务");
  for (const [i, words] of ["which one", "long", "which two", "which three"].entries()) {
    await app.type(words);
    await app.key("Enter");
    await app.run(
      `new Promise(r => { const look = () => document.querySelectorAll('.end').length > ${i} ? r() : requestAnimationFrame(look); look(); })`,
    );
  }
  await app.see(".rail [aria-current=true]", "which");
  await app.see(".rail b", "which three");
  await app.is(
    "document.querySelector('.rail').getBoundingClientRect().left - document.querySelector('.view').getBoundingClientRect().left < 12",
    true,
  );
  await app.is("document.querySelectorAll('.rail small')[1].textContent.startsWith('第 0 段：一行 重点 和 code。')", true);
  const landed = (i) =>
    app.run(`new Promise(r => { let last = null, same = 0; const look = () => {
      const top = Math.round(document.querySelectorAll('.column > .item')[${i}].getBoundingClientRect().top - document.querySelector('.talk').getBoundingClientRect().top);
      same = top === last ? same + 1 : 0; last = top;
      same > 10 ? r(top) : requestAnimationFrame(look);
    }; look(); })`);
  await app.click(".rail button", "long");
  const top = await landed(1);
  assert.ok(Math.abs(top - 24) < 8, `it stopped at ${top}`);
  await app.see(".rail [aria-current=true]", "long");
});

test("diagrams are drawn as images, nothing in them runs, and what can't be drawn stays code", async () => {
  await app.click("nav .row", "新任务");
  await app.type("draw");
  await app.key("Enter");
  await app.see(".end");
  await app.see(".drawing.mermaid");
  await app.see(".drawing.svg");
  await app.run("Promise.all([...document.querySelectorAll('.picture img')].map(i => i.decode()))");
  const sizes = await app.run("[...document.querySelectorAll('.picture img')].map(i => i.naturalWidth > 0)");
  assert.deepEqual(sizes, [true, true]);
  await app.see(".code pre", "A[[[");
  await app.click(".code button[aria-label='预览']");
  await app.run(
    "new Promise(r => { const f = document.querySelector('.code iframe'); f.addEventListener('load', r, { once: true }); setTimeout(r, 1000); })",
  );
  assert.equal(await app.run("typeof window.hurt"), "undefined");
  await app.click(".picture");
  await app.see(".whole[open] img");
  // Small as it is written, it is as large as the window lets it be: it stays sharp.
  await app.is("(i => i.getBoundingClientRect().width > i.naturalWidth * 1.5)(document.querySelector('.whole[open] img'))", true);
  // Esc closes the picture; it is not the Esc that stops a task.
  await app.is("dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))", true);
  await app.click(".whole[open] [aria-label^='关闭']");
  await app.gone(".whole[open]");
});

test("one choice is the answer; several questions come one by one, and there is always room for one's own words", async () => {
  await start("choose");
  await app.see(".ask .option:focus", "用默认值");
  // A key that comes with the card was meant for something else.
  await app.key("2");
  await app.is("document.querySelectorAll('.ask').length", 1);
  await app.click(".ask .option", "停下来");
  await app.see(".prose", '答案：[["停下来"]]');
  await app.is("document.activeElement.id", "message");

  await start("choose two");
  await app.see(".ask h2", "配置坏了怎么办？");
  await app.see(".ask .pages", "1 / 2");
  // One's own words and the way past the question share a line, and the answer takes the place of the latter.
  await app.is("[...document.querySelectorAll('.own button')].map((e) => e.textContent).join()", "跳过");
  await app.run("document.querySelector('.own input').focus()");
  await app.call("Input.insertText", { text: "先问我" });
  await app.key("Enter");
  await app.see(".ask h2", "要补哪些测试？");
  await app.is("document.querySelectorAll('.ask .main').length", 0);
  await app.click(".ask .option", "单元测试");
  await app.click(".ask .option", "窗口测试");
  await app.click(".ask .main", "回答");
  await app.see(".prose", '答案：[["先问我"],["单元测试","窗口测试"]]');

  await start("choose nothing");
  await app.click(".ask .plain", "跳过");
  await app.see(".prose", "答案：null");
});

test("a card stays inside a small window, with its buttons and the message box in sight", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  try {
    for (const words of ["choose", "chain", "change it"]) {
      await start(words);
      await app.see(".ask .buttons");
      await app.run("Promise.allSettled(document.getAnimations().map(a => a.finished))");
      const [card, buttons, box, head] = await app.run(
        "['.ask', '.ask .buttons', '#message', 'header'].map(s => document.querySelector(s).getBoundingClientRect()).map(r => ({ top: r.top, bottom: r.bottom }))",
      );
      assert.ok(card.top >= head.bottom, `${words}: the card begins at ${card.top}`);
      assert.ok(buttons.bottom <= card.bottom && box.bottom <= 480, words);
      await app.click(".ask .buttons button");
      if (words !== "choose") await app.key("Enter");
      await app.gone(".ask");
    }
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

/** The clock of the page goes on by so much, for good until it is put right with 0. */
const later = (ms) => app.run(`{ window.clock ??= Date.now; Date.now = () => window.clock() + ${ms}; }`);

test("what the agent thinks is seen in the opened list while it thinks, and gives way to the whole of it on a click", async () => {
  await start("think");
  await app.see(".now", "思考中");
  await later(3000);
  await app.see(".now", "已用");
  // Closed there is the line only: nothing hangs below it.
  await app.is("document.querySelectorAll('.aloud, .going > :not(.now-and)').length", 0);
  await later(0);
  await app.click(".now");
  await app.see(".sofar .aloud", "再盖上读到的值");
  // The last lines are those in sight.
  await app.is(
    "(({ scrollHeight, scrollTop, clientHeight }) => scrollHeight - scrollTop - clientHeight < 2)(document.querySelector('.aloud'))",
    true,
  );
  await app.is("document.querySelector('.aloud').textContent.includes('`')", false);
  // It is seen as it comes, below its row, until all of it is opened.
  await app.see(".sofar .step", "思考");
  await app.is("document.querySelectorAll('.aloud').length", 1);
  await app.click(".sofar .step", "思考");
  await app.gone(".aloud");
  await app.see(".sofar .thought", "配置坏了就启动不了");
});

test("a long call is seen while it is written, and a connection that broke is no thought", async () => {
  await start("slow page");
  await app.see(".now", "正在写入白板");
  await app.see(".now", "主界面");
  await app.see(".now .time", "40 行");
  await app.gone(".aloud");
  await app.click(".now");
  await app.see(".sofar .step", "先想好布局");
  // In the list it is a row like the others, with what is written below it, and nothing hangs below the box.
  await app.see(".sofar .step", "主界面");
  await app.see(".sofar .aloud.mono", "第 40 段");
  await app.gone(".going > :not(.now-and, :has(.sofar))");
  await app.click(".sofar .step", "主界面");
  await app.see(".sofar pre", "<p>第 1 段</p>");
  await app.key("Escape");
  await app.see(".item:last-child .note", "已停止");
  // Also right after words of the agent, when nothing else stands in the list yet.
  await start("slow page, said");
  await app.see(".now .time", "40 行");
  await app.click(".now");
  await app.see(".sofar .aloud.mono", "第 40 段");
  await app.click(".now");
  await app.gone(".sofar");
  await app.key("Escape");
  await app.gone(".now");
  await start("slow page breaks");
  await app.see(".now", "正在重新连接");
  await app.gone(".aloud");
  await app.key("Escape");
  await app.gone(".now");
});

test("a new try that came through is told as over, also while the model thinks without a word", async () => {
  fs.rmSync(path.join(project, "come.txt"), { force: true });
  await start("slow page breaks twice, said");
  await app.see(".note", "模型服务响应超时，正在第 2 次重试");
  await app.see(".now", "正在重新连接");
  fs.writeFileSync(path.join(project, "come.txt"), "");
  await app.see(".note", "模型服务响应超时，已重试 2 次");
  await app.see(".now", "思考中");
  await app.key("Escape");
  await app.gone(".now");
});

test("what a command prints is seen in the opened list while it runs, and how long it has run", async () => {
  await start("silent");
  await app.see(".now", "跑解析器的测试");
  await app.gone(".aloud");
  await app.click(".now");
  await app.see(".sofar .aloud[aria-label=输出]", "ok 2 - no file");
  await later(20_000);
  await app.see(".now", "本步 2");
  await later(0);
  await app.key("Escape");
  await app.gone(".now");
});

test("when nothing comes from the model for a while the line says so, and not while a step runs", async () => {
  await start("slow page");
  await app.see(".now .time", "40 行");
  await app.is("document.querySelector('.now').textContent.includes('等待模型响应')", false);
  await later(8000);
  await app.see(".now", "等待模型响应");
  await app.key("Escape");
  await app.see(".item:last-child .note", "已停止");
  await later(0);
  await start("wait");
  await app.see(".now", "npm test");
  await later(10_000);
  await app.see(".now", "已用 1");
  await app.is("document.querySelector('.now').textContent.includes('等待模型响应')", false);
  await app.key("Escape");
  await app.gone(".now");
  await later(0);
});

test("a call of an MCP server shows all that it is given", async () => {
  await start("issue");
  await app.see(".ask h2", "允许 github 使用 create_issue 吗？");
  assert.deepEqual(await app.run("[...document.querySelectorAll('.rest dt')].map(e => e.textContent)"), [
    "owner",
    "title",
    "labels",
    "body",
  ]);
  await app.see(".rest dd", "两件商品按一件算。");
  await app.click(".ask .once");
  await app.gone(".ask");
});

test("a command that is longer than a line does not push the conversation aside", async () => {
  await start("wait wide");
  await app.see(".now .cut", "find");
  const over = () =>
    app.run(
      "(() => { const t = document.querySelector('.talk'); t.scrollLeft = 500; return [t.scrollLeft, t.scrollWidth - t.clientWidth]; })()",
    );
  assert.deepEqual(await over(), [0, 0]);
  await app.click(".now");
  await app.see(".sofar .step", "find");
  assert.deepEqual(await over(), [0, 0]);
});

test("the user's own message has a button that copies it, there when the pointer is", async () => {
  await start("which to\ncopy");
  await app.see(".end");
  const seen = "getComputedStyle(document.querySelector('.uttered .round')).opacity";
  await app.run("navigator.clipboard.writeText = async (text) => void (window.copied = text)");
  await app.is(seen, "0");
  const [x, y] = await app.run(
    "(b => [b.left + b.width / 2, b.top + b.height / 2])(document.querySelector('.uttered .mine').getBoundingClientRect())",
  );
  await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await app.is(seen, "1");
  await app.click(".uttered .round");
  await app.is("window.copied", "which to\ncopy");
  await app.see(".uttered .round[aria-label='已复制']");
});
