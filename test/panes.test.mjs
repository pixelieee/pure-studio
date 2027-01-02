// The tabs of the pane are there again when the window opens the next time.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, test } from "node:test";
import { idOf, NO_TABS, put } from "../src/ui/pane/tabs.ts";
import { readPane, written } from "../src/ui/state/tasks/panes.ts";
import { clean } from "./clean.mjs";
import { agent, project, store } from "./shared.mjs";
import { openApp } from "./window.mjs";

const web = (id, url, more = {}) => ({
  kind: "web",
  id,
  now: { url, title: "Page", loading: true, back: true, forward: false, ...more },
});
const of = (...tabs) => tabs.reduce(put, NO_TABS);

test("what ended with the window is left out, and the tab before it comes to the front", () => {
  const terminal = { kind: "terminal", id: "terminal 1", shell: "PowerShell", runs: "", since: 0 };
  const command = { kind: "command", id: "c1", name: "tests" };
  const again = readPane(
    written(
      of({ kind: "changes" }, { kind: "file", path: "a.ts" }, web("web 1", "https://a.example/led", { led: true }), command, terminal),
    ),
  );
  assert.deepEqual(again.row.map(idOf), ["changes", "file a.ts"]);
  assert.deepEqual([again.used[0], again.open], ["file a.ts", true]);
  assert.equal(written(of(terminal)), "");
  assert.equal(readPane(null), undefined);
});

test("a page comes back under a name of its own, at rest, and only from an address of the web", () => {
  const text = written(of(web("web 1", "https://a.example/x"), web("web 2", ""), web("web 3", "data:text/html,x"), { kind: "board" }));
  // What it does at the moment makes no difference.
  assert.equal(text, written(of(web("web 1", "https://a.example/x", { loading: false, back: false }), { kind: "board" })));
  const [one, two] = [readPane(text), readPane(text)];
  assert.deepEqual(one.row[0].now, { url: "https://a.example/x", title: "Page", loading: false, back: false, forward: false });
  assert.notEqual(one.row[0].id, two.row[0].id);
  assert.deepEqual(one.used, ["board", one.row[0].id]);
});

test("a kind that this version does not know is left out", () => {
  const tabs = of({ kind: "files" }, { kind: "board" });
  const text = JSON.stringify({ ...tabs, row: [...tabs.row, { kind: "other" }], used: ["other", ...tabs.used] });
  assert.deepEqual(readPane(text), tabs);
});

const server = http.createServer((_, answer) => answer.end("<title>Shop</title><h1>Open</h1>"));
let app;
after(async () => {
  await app?.close();
  server.close();
  clean(project);
});

test("the next window has the tabs of a conversation, in their order, with the same one in front", async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const site = `http://127.0.0.1:${server.address().port}/`;
  execFileSync("git", ["init", "-q"], { cwd: project });
  // Where the agent keeps its conversations is no work of the task.
  fs.writeFileSync(path.join(store, ".gitignore"), "*\n");
  fs.writeFileSync(path.join(project, "read-me.txt"), "the text of it\n");
  const settings = { projects: [project], lang: "zh", theme: "dark" };
  const options = { agent, env: { FAKE_STORE: store } };
  app = await openApp({ ...options, settings });
  const open = async () => {
    await app.click(".row", "整理导入顺序");
    await app.see(".mine", "整理导入顺序");
  };
  await open();
  await app.key("t", 2);
  await app.run("document.querySelector('.sheet:not([hidden]) .address').focus()");
  await app.call("Input.insertText", { text: site });
  await app.key("Enter");
  await app.see(".tab", "Shop");
  await app.tab("终端");
  await app.tab("文件");
  await app.click("[data-path='read-me.txt']");
  await app.see(".sheet:not([hidden])", "the text of it");
  const tabs = "[...document.querySelectorAll('.tab')].map((t) => t.textContent.trim()).join()";
  const front = "document.querySelector('.tab [aria-selected=true]').textContent.trim()";
  await app.type("rewrite in made.txt");
  await app.key("Enter");
  await app.see(".ask button", "允许");
  fs.writeFileSync(path.join(project, "made.txt"), "made by the task\n");
  await app.click(".ask button", "允许");
  await app.see(".changed", "1 个文件有改动");
  await app.is("JSON.stringify(JSON.parse(localStorage.getItem('times s1')).at(-1).slice(3))", '[[["made.txt",1,0]],0]');
  const before = (await app.run(tabs)).split(",");
  assert.equal(before.length, 4, before.join());
  await app.close(true);
  app = await openApp({ ...options, data: app.data });
  await open();
  await app.see(".sheet:not([hidden])", "the text of it");
  await app.is(tabs, [before[0], ...before.slice(2)].join());
  await app.is(front, "read-me.txt");
  // The page is loaded when it is looked at, and not before.
  assert.deepEqual(await app.pages(), []);
  // What the task has changed is told from what was there before it.
  await app.tab("改动");
  await app.see(".review .sheet:not([hidden])", "made.txt");
  await app.is("document.querySelector('.review .sheet:not([hidden])').textContent.includes('read-me.txt')", false);
  await app.click(".tab [role=tab]", "Shop");
  await app.until("the page", async () => (await app.pages()).includes(site));
});
