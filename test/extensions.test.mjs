// The pages of the extensions: the user adds, changes, switches and removes what is their own, all in the window.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const agent = path.join(import.meta.dirname, "fake-pure.mjs");
const project = fs.mkdtempSync(path.join(os.tmpdir(), "project-"));
let app;
before(async () => {
  app = await openApp({ agent, settings: { projects: [project], lang: "zh", theme: "light" } });
  await app.key(",", 2);
});
after(async () => {
  await app.close();
  clean(project);
});
const write = async (label, text) => {
  await app.run(`(() => { const i = document.querySelector('.writing [aria-label="${label}"]') ??
    [...document.querySelectorAll('.writing label')].find((l) => l.textContent.startsWith(${JSON.stringify(label)})).querySelector('input');
    i.focus(); i.select(); })()`);
  await app.call("Input.insertText", { text });
};
const more = (name) =>
  app.run(
    `[...document.querySelectorAll('.setting')].find((s) => s.textContent.startsWith("${name}")).querySelector('[aria-label="更多"]').click()`,
  );
const isOn = (name) => `document.querySelector('.switch[aria-label="${name}"]')?.getAttribute('aria-checked')`;

test("a server is added by hand, changed without its key being shown, switched and removed", async () => {
  await app.click("nav .row", "MCP 服务器");
  await app.click("h2 button", "添加");
  await app.is("document.querySelector('.writing .main').disabled", true);
  await write("名称", "github");
  await app.see(".writing em", "已经有同名的了");
  await write("名称", "files");
  await write("命令", "npx -y files 'C:\\\\my folder'");
  await write("名称", "files");
  await app.run("document.querySelector('.pairs input').focus()");
  await app.call("Input.insertText", { text: "FILES_KEY" });
  await write("值 FILES_KEY", "s3cret");
  await app.click(".writing .main", "保存");
  await app.gone(".writing");
  await app.see(".extension", "2 个工具");
  await app.click(".said.link", "files");
  await app.see(".details", "FILES_KEY");
  await app.is("document.body.textContent.includes('s3cret')", false);
  await more("files");
  await app.click(".menu .entry", "编辑");
  await app.is("document.querySelector('.pairs [type=password]').placeholder", "已保存，不改就留空");
  await write("命令", "missing");
  await app.key("Enter");
  await app.see(".said .bad", "找不到这个命令，可能还没有安装");
  await app.click('.switch[aria-label="files"]');
  await app.is(isOn("files"), "false");
  await app.gone(".said .bad", "找不到这个命令");
  await more("files");
  await app.click(".menu .entry", "移除");
  await app.click(".sure .main", "移除");
  await app.gone(".extension", "files");
});

test("the configuration from a README fills the form", async () => {
  await app.click("h2 button", "添加");
  const config = {
    mcpServers: { linear2: { command: "npx", args: ["linear"], env: { TOKEN: "t" }, autoApprove: "all" }, other: { url: "https://o.dev" } },
  };
  await app.run(`(() => {
    const data = new DataTransfer(); data.setData("text", ${JSON.stringify(JSON.stringify(config))});
    document.querySelector('.writing input').dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  })()`);
  await app.is("[...document.querySelectorAll('.writing input')].map((i) => i.value).join('|')", "linear2|npx linear|TOKEN|t||");
  await app.see(".writing .hint", "还有 1 个");
  await app.key("Escape");
  await app.gone(".writing");
  await app.see("h1", "MCP 服务器");
});

test("a project's server that was approved can be stopped again", async () => {
  await app.click(".pending-row button", "查看");
  await app.click(".pending-row button", "批准");
  await app.is(isOn("linear"), "true");
  await app.click('.switch[aria-label="linear"]');
  await app.see(".pending-row", "linear");
});

test("a hook is added, refused with a reason, switched and removed", async () => {
  await app.click("nav .row", "钩子");
  await app.click("h2 button", "添加");
  await write("命令", "npm run lint");
  await write("哪些工具", "(");
  await app.key("Enter");
  await app.see(".writing .trouble", "no valid pattern");
  await write("哪些工具", "edit|write");
  await app.click(".writing .pick", "用完工具后");
  await app.click(".writing .menu .entry", "用工具前");
  await app.click(".writing .main", "保存");
  await app.gone(".writing");
  await app.see(".setting", "npm run lint用工具前 · edit|write");
  await app.click('.switch[aria-label="npm run lint"]');
  await app.is(isOn("npm run lint"), "false");
  await more("npm run lint");
  await app.click(".menu .entry", "移除");
  await app.click(".sure .main", "移除");
  await app.gone(".setting", "npm run lint");
});

test("what a project brings along and waits for approval is marked, until it is approved", async () => {
  const counts = "[...document.querySelectorAll('nav .wait')].map(e => e.parentElement.innerText.replace(/\\s+/g, ' ').trim()).join()";
  await app.is(counts, "MCP 服务器 1,钩子 1");
  await app.key("Escape");
  await app.see("nav .row.strong:has(.dot.due)", "设置");
  await app.key(",", 2);
  await app.click("nav .row", "MCP 服务器");
  await app.click(".pending-row button", "查看");
  await app.click(".pending-row button", "批准");
  await app.is(counts, "钩子 1");
  await app.click("nav .row", "钩子");
  await app.click(".pending-row button", "查看");
  await app.click(".pending-row button", "批准");
  await app.is(counts, "");
  await app.key("Escape");
  await app.gone("nav .dot");
  await app.key(",", 2);
});

test("a skill is switched off by its name, and a new one is asked of the agent", async () => {
  await app.click("nav .row", "技能");
  await app.click('.switch[aria-label="release-notes"]');
  await app.is(isOn("release-notes"), "false");
  await app.is(isOn("add-provider"), "true");
  await app.click("h2 button", "添加");
  await app.click(".bring .origin", "让 agent 写一个");
  await app.see("h1", "接下来做什么");
  assert.match(await app.run("document.querySelector('#message').value"), /新建一个技能/);
  await app.key(",", 2);
});

test("the user's instructions are written in the window, and stay", async () => {
  await app.click("nav .row", "指令文件");
  await app.see(".wording");
  await app.is("document.querySelector('.wording').value", "");
  await app.run("document.querySelector('.wording').focus()");
  await app.call("Input.insertText", { text: "用中文回答。" });
  await app.click(".wording-foot .main", "保存");
  await app.gone(".wording-foot .main");
  await app.click("nav .row", "技能");
  await app.click("nav .row", "指令文件");
  await app.is("document.querySelector('.wording')?.value", "用中文回答。");
});

test("when the file was changed elsewhere, what was typed stays and can be saved again", async () => {
  await app.run("document.querySelector('.wording').focus(); document.querySelector('.wording').select()");
  await app.call("Input.insertText", { text: "别处改过也不丢。" });
  await app.click(".wording-foot .main", "保存");
  await app.see(".trouble", "请再保存一次");
  await app.is("document.querySelector('.wording').value", "别处改过也不丢。");
  await app.click(".wording-foot .main", "保存");
  await app.gone(".wording-foot .main");
  await app.gone(".trouble");
});

test("an agent gets a model of its own, and the user writes another agent", async () => {
  await app.click("nav .row", "Agents");
  const model = (name) => `document.querySelector('.pick[aria-label="${name} 模型"]')?.textContent`;
  await app.is(model("主 agent"), "fake-1 · 高");
  await app.is(model("探索"), "跟主 agent 一样");
  await app.click('.pick[aria-label="探索 模型"]');
  await app.click(".menu .entry", "Fake 2");
  await app.is(model("探索"), "Fake 2");
  await app.click('.pick[aria-label="探索 模型"]');
  await app.click(".menu .entry", "跟主 agent 一样");
  await app.is(model("探索"), "跟主 agent 一样");
  await app.click("h2 button", "添加");
  await write("名称", "Doc writer");
  await write("什么时候用它", "写文档");
  await app.is("document.querySelector('.writing .main').disabled", true);
  await app.run("document.querySelector('.writing textarea').focus()");
  await app.call("Input.insertText", { text: "短句。" });
  await app.click(".writing .seg button", "只读");
  await app.click(".writing .main", "保存");
  await app.see(".setting", "doc-writer写文档");
  await more("doc-writer");
  await app.click(".menu .entry", "编辑");
  await app.is("document.querySelector('.writing textarea').value", "短句。");
  await app.is("document.querySelector('.writing .seg [aria-checked=true]').textContent", "只读");
  await app.key("Escape");
  await more("doc-writer");
  await app.click(".menu .entry", "移除");
  await app.click(".sure .main", "移除");
  await app.gone(".setting", "doc-writer");
});
