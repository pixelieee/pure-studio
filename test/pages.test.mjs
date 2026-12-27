import assert from "node:assert/strict";
import { test } from "node:test";
import { searched } from "../src/ui/settings/pages.ts";
import { translator } from "../src/ui/words.ts";

const found = (text, lang = "zh") => searched(text, true, translator(lang)).map(({ page, row }) => row ?? page.name);

test("a setting is found by its name, by the choices in it, and by what other apps call it, in both languages", () => {
  assert.deepEqual(found("主题"), ["主题"]);
  for (const [text, name] of [
    ["深色", "主题"],
    ["字号", "界面大小"],
    ["密钥", "模型服务"],
    ["API Key", "模型服务"],
    ["key", "模型服务"],
    ["提示词", "指令文件"],
    ["cookie", "网页数据"],
  ])
    assert.ok(found(text).includes(name), `${text}: ${found(text)}`);
  assert.ok(found("dark", "en").includes("主题"));
  // Only from the beginning of such a name: a letter in the middle of one would find nearly all.
  assert.deepEqual(found("ookie"), []);
  assert.deepEqual(found("no such setting"), []);
});
