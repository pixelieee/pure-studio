// An MCP server as text: command lines, configurations from READMEs, and what is sent when one is changed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { draftOf, EMPTY, joinCommand, patchOf, readConfig, splitCommand, troubleOf } from "../src/ui/settings/extensions/server-text.ts";

test("a command line falls into its words, with Windows paths as they are", () => {
  assert.deepEqual(splitCommand("npx -y @scope/server"), ["npx", "-y", "@scope/server"]);
  assert.deepEqual(splitCommand('  "C:\\Program Files\\x.exe"  --dir="a b" \'\' '), ["C:\\Program Files\\x.exe", "--dir=a b", ""]);
  for (const words of [["a b", "", 'say "hi" it\'s', "'", '"', "x\ty", "C:\\a b\\"], []])
    assert.deepEqual(splitCommand(joinCommand(words)), words);
});

test("a configuration is read as READMEs show it", () => {
  const one = { command: "npx", args: ["-y", "s"], env: { KEY: "k" }, cwd: "/x", autoApprove: "all" };
  const draft = { name: "s", kind: "command", command: "npx -y s", url: "", pairs: [{ name: "KEY", value: "k" }], rest: { cwd: "/x" } };
  for (const text of [
    JSON.stringify({ mcpServers: { s: one } }, null, 2),
    JSON.stringify({ servers: { s: one } }),
    JSON.stringify({ mcp: { servers: { s: one } } }),
    JSON.stringify({ s: one }),
    `"s": ${JSON.stringify(one)},`,
  ])
    assert.deepEqual(readConfig(text), [draft], text);
  assert.equal(readConfig(JSON.stringify(one))[0].name, "");
  assert.equal(readConfig('{"mcpServers":{"a":{"command":"x"},"b":{"url":"https://b.dev"}}}').length, 2);
  for (const text of ["npx -y s", "{", "{}", "[1]", '{"a":1}', '"quoted"', "https://x.dev/mcp"])
    assert.deepEqual(readConfig(text), [], text);
});

test("only what changed is sent, and a value that is saved is never sent back empty", () => {
  const was = {
    ...draftOf("s", { command: "npx", args: ["s"] }),
    pairs: [
      { name: "KEPT", value: "", kept: true },
      { name: "GONE", value: "", kept: true },
      { name: "NEW", value: "", kept: true },
    ],
  };
  assert.deepEqual(patchOf(was, was), {});
  const pairs = [was.pairs[0], { ...was.pairs[2], value: "2" }, { name: " MORE ", value: "1" }, { name: "", value: "x" }];
  assert.deepEqual(patchOf({ ...was, pairs }, was), { env: { GONE: null, NEW: "2", MORE: "1" } });
  assert.deepEqual(patchOf({ ...was, command: 'npx "a b"', pairs: was.pairs }, was), { command: "npx", args: ["a b"] });
  assert.deepEqual(patchOf({ ...was, kind: "url", url: "https://x.dev", pairs: [] }, { ...was, pairs: [] }), {
    command: null,
    args: null,
    env: null,
    url: "https://x.dev",
  });
  assert.deepEqual(patchOf({ ...EMPTY, name: "n", command: "node s.js", rest: { cwd: "/x" } }, null), {
    cwd: "/x",
    command: "node",
    args: ["s.js"],
  });
});

test("why a server does not run is said in plain words", () => {
  const cases = {
    'the script run.cmd needs "node", which is not on PATH': "找不到这个命令，可能还没有安装",
    "connecting timed out after 30 s": "等待超时，没有回应",
    "Error POSTing to endpoint (HTTP 401)": "密钥无效或没有权限",
    "fetch failed": "无法连接到这个地址",
    "MCP error -32000: Connection closed": "启动后意外退出",
  };
  for (const [error, says] of Object.entries(cases)) assert.equal(troubleOf(error), says, error);
  assert.equal(troubleOf("something of its own"), null);
});
