// The plus of the message box: what it puts into the message, and its second menu.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { nameOf } from "../src/main/project/files.ts";
import { clean } from "./clean.mjs";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

const text = "document.querySelector('#message').value";
const entries = (menu) =>
  app.run(
    `[...document.querySelectorAll('${menu} .entry')].filter(e => e.closest('[popover]').matches('${menu}')).map(e => (e.disabled ? '- ' : '') + e.innerText.replace(/\\s+/g, ' ').trim())`,
  );
const plus = async () => {
  await app.click(".adds");
  await app.see(".adds + .menu .entry");
};
/** Choose files as the system's dialog would. */
const choose = async (...files) => {
  const { result } = await app.call("Runtime.evaluate", { expression: "document.getElementById('files')" });
  await app.call("DOM.setFileInputFiles", { objectId: result.result.objectId, files });
};

test("a file or folder is named by its path in the project, one from elsewhere by its whole path", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "name-"));
  t.after(() => clean(root));
  fs.mkdirSync(path.join(root, "src", "deep"), { recursive: true });
  fs.writeFileSync(path.join(root, "src", "a.ts"), "");
  const whole = (...parts) => path.join(root, ...parts).replaceAll(path.sep, "/");
  assert.equal(nameOf(root, path.join(root, "src", "a.ts")), "src/a.ts");
  assert.equal(nameOf(root, path.join(root, "src", "deep")), "src/deep/");
  assert.equal(nameOf(root, root), "./");
  assert.equal(nameOf(path.join(root, "src"), path.join(root, "other.ts")), whole("other.ts"));
  assert.equal(nameOf(path.join(root, "src"), root), `${whole()}/`);
  assert.equal(nameOf("", path.join(root, "src", "a.ts")), whole("src", "a.ts"));
});

test("the plus says what there is, with its keys, and what can't be done now", async () => {
  await app.see(".pick", "fake-1");
  await plus();
  assert.deepEqual(await entries(".adds + .menu"), ["图片或文件 Ctrl+U", "文件夹", "提及文件 @", "命令 /", "Swarm", "扩展"]);
  await app.key("Escape");
  await start("wait here");
  await app.see(".now");
  await plus();
  await app.see(".adds + .menu .entry:disabled", "Swarm");
  // Greyed without a word: "running" would be read as said of the entry itself.
  assert.equal((await entries(".adds + .menu")).at(-2), "- Swarm");
  await app.is("document.querySelector('.adds + .menu .entry:disabled').title", "任务结束后可用");
  await app.run("[...document.querySelectorAll('.adds + .menu .entry')].at(-1).click()");
  await app.see(".beyond .entry:disabled", "release-notes");
  assert.equal((await entries(".beyond"))[0], "- release-notes");
  await app.key("Escape");
  await app.gone(".beyond .entry");
  await app.key("Escape");
  await app.gone(".adds + .menu .entry");
  await app.key("Escape");
  await app.gone(".now");
});

test("pictures go along, other files are named at the caret", async () => {
  await app.key("n", 2);
  await app.type("look at");
  fs.writeFileSync(path.join(project, "my notes.txt"), "a");
  const picture = path.join(project, "dot.png");
  fs.writeFileSync(
    picture,
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
  );
  fs.writeFileSync(path.join(project, "drawing.svg"), "<svg/>");
  await choose(picture, path.join(project, "my notes.txt"), path.join(project, "drawing.svg"));
  await app.is(text, 'look at @"my notes.txt" @drawing.svg ');
  await app.is("document.querySelectorAll('.say .thumb').length", 1);
});

test("a command begins the message, also before what is written already", async () => {
  await app.key("n", 2);
  await app.run("document.querySelector('#message').select()");
  await app.type("what for");
  await plus();
  await app.click(".adds + .menu .entry", "命令");
  await app.is(text, "/ what for");
  await app.see(".offers .hit", "Swarm");
  await app.key("Escape");
});

test("the extensions stand in a second menu: by the keys, and back", async () => {
  await plus();
  // It is there once the agent has named its skills.
  await app.see(".adds + .menu .entry", "扩展");
  await app.until("the entry to have the focus", () =>
    app.run(
      "(() => { const e = [...document.querySelectorAll('.adds + .menu .entry')].at(-1); e.focus(); return e === document.activeElement; })()",
    ),
  );
  await app.key("ArrowRight");
  await app.see(".beyond .entry", "release-notes");
  await app.see(".beyond .entry", "待批准");
  await app.is("document.activeElement.innerText.trim()", "release-notes");
  await app.key("ArrowDown");
  await app.is("!!document.activeElement.closest('.beyond')", true);
  await app.key("ArrowLeft");
  await app.gone(".beyond .entry");
  await app.is("document.activeElement.innerText.trim()", "扩展");
  await app.key("ArrowRight");
  await app.click(".beyond .entry", "release-notes");
  await app.is(text, "/skill:release-notes what for");
  await app.gone(".adds + .menu .entry");
});

test("the second menu opens under the pointer and stays inside the window", async () => {
  await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  try {
    await plus();
    const [x, y] = await app.run(
      "(() => { const b = [...document.querySelectorAll('.adds + .menu .entry')].at(-1).getBoundingClientRect(); return [b.x + 40, b.y + 10]; })()",
    );
    await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await app.see(".beyond .entry", "release-notes");
    const box = await app.run(
      "(() => { const { left, top, right, bottom } = document.querySelector('.beyond').getBoundingClientRect(); return [left, top, right, bottom]; })()",
    );
    assert.ok(box[0] >= 0 && box[1] >= 0 && box[2] <= 720 && box[3] <= 480, box.join());
    await app.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 300, y: 60 });
    await app.gone(".beyond .entry");
    await app.key("Escape");
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});
