import assert from "node:assert/strict";
import { test } from "node:test";
import { searched } from "../src/ui/settings/pages.ts";
import { translator } from "../src/ui/words.ts";

const found = (text, lang = "zh") => searched(text, { memory: {} }, translator(lang)).map(({ page, row }) => row ?? page.name);

test("a setting is found by its name, by the choices in it, and by what other apps call it, in both languages", () => {
  assert.deepEqual(found("主题"), ["主题"]);
  for (const [text, name] of [
    ["深色", "主题"],
    ["字号", "界面大小"],
    ["密钥", "模型服务"],
    ["API Key", "模型服务"],
    ["key", "模型服务"],
    ["提示词", "指令文件"],
    ["memory", "记忆"],
    ["偏好", "记忆"],
    ["cookie", "网页数据"],
    // As people say it, with a word that goes with any setting.
    ["dark mode", "主题"],
    ["夜间模式", "主题"],
    ["暗黑模式", "主题"],
    ["切换深色", "主题"],
    ["font size", "界面大小"],
    ["字体大小", "界面大小"],
    ["修改密钥", "模型服务"],
    ["改快捷键", "快捷键"],
    ["删除数据", "网页数据"],
    ["思考强度", "Agents"],
    ["换模型", "Agents"],
    ["浏览器", "Agent 使用内置浏览器"],
    ["browser", "Agent 使用内置浏览器"],
    ["agent 浏览器", "Agent 使用内置浏览器"],
  ])
    assert.ok(found(text).includes(name), `${text}: ${found(text)}`);
  assert.ok(found("dark", "en").includes("主题"));
  // Only from the beginning of such a name: a letter in the middle of one would find nearly all.
  assert.deepEqual(found("ookie"), []);
  assert.deepEqual(found("no such setting"), []);
  // Such a word alone tells nothing, and one that is not known is not passed over.
  assert.deepEqual(found("size"), []);
  assert.deepEqual(found("dark horse"), []);
  assert.deepEqual(found("自动压缩"), ["自动压缩上下文"]);
});
