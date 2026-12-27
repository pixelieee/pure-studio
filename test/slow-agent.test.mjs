// The settings with an agent that takes its time, and with one that is older than they are.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { clean } from "./clean.mjs";
import { agent } from "./shared.mjs";
import { openApp } from "./window.mjs";

const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "slow-agent-")));
after(() => clean(project));
/** Where the agent keeps what it remembers. */
const memory = path.join(project, "memory.json");
fs.writeFileSync(memory, "{}");
const settings = { projects: [project], lang: "zh", theme: "light" };
/** Where each page stands in the list, by its name. */
const TOP =
  "Object.fromEntries([...document.querySelectorAll('nav .row.icons')].map((r) => [[...r.childNodes].find((n) => n.nodeType === 3).data, r.getBoundingClientRect().top]))";

/** The agent answers nothing before this file is there. */
const holding = async (env, use) => {
  const go = path.join(project, `go-${Object.keys(env).length}-${process.hrtime.bigint()}`);
  const app = await openApp({ agent, settings, env: { ...env, FAKE_HOLD: go } });
  try {
    await app.see(".where");
    await app.key(",", 2);
    await app.see("h1", "通用");
    await use(app, () => fs.writeFileSync(go, ""));
  } finally {
    fs.writeFileSync(go, "");
    await app.close();
  }
};

test("every page is listed and found before the agent answers, and none moves when it does", () =>
  holding({ FAKE_MEMORY: memory }, async (app, answer) => {
    const before = await app.run(TOP);
    for (const name of ["Agents", "上下文", "用量", "指令文件", "技能", "记忆", "MCP 服务器", "钩子"]) assert.ok(name in before, name);
    // Each page says quietly that something is on its way.
    for (const name of ["Agents", "模型服务", "权限", "上下文", "用量", "指令文件", "技能", "记忆", "MCP 服务器", "钩子"]) {
      await app.click("nav .row.icons", name);
      await app.see("h1", name);
      await app.see(".page [aria-busy=true]");
      assert.equal(await app.run("document.querySelector('.page [role=alert]')"), null, name);
    }
    await app.click(".seek input");
    await app.call("Input.insertText", { text: "防止重复" });
    await app.see("nav .row", "防止重复循环");
    await app.key("Enter");
    await app.see("h1", "上下文");
    answer();
    // It leads to the row as soon as that is there.
    await app.see(".setting.sought", "防止重复循环");
    await app.click(".seek input");
    await app.key("Escape");
    await app.see("nav .row", "通用");
    assert.deepEqual(await app.run(TOP), before);
    for (const name of ["Agents", "模型服务", "权限", "用量", "指令文件", "技能", "记忆", "MCP 服务器", "钩子"]) {
      await app.click("nav .row.icons", name);
      await app.see("h1", name);
      await app.gone(".page [aria-busy=true]");
    }
  }));

test("what an older agent does not have goes from the list, and a page of it that is open says so", () =>
  holding({ FAKE_OLD: "1" }, async (app, answer) => {
    const before = await app.run(TOP);
    await app.click("nav .row.icons", "上下文");
    await app.see(".page [aria-busy=true]");
    answer();
    await app.see(".page .none", "这个版本的 pure 还没有这一项");
    await app.gone("nav .row.icons", "上下文");
    const now = await app.run(TOP);
    for (const name of ["通用", "快捷键", "已归档"]) assert.equal(now[name], before[name], name);
    assert.ok("模型服务" in now);
  }));
