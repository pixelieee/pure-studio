// JSON-RPC over lines, without a program at the other end.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Connection, RpcError } from "../src/main/guests/connection.ts";

const opened = (side = {}) => {
  const sent = [];
  const link = new Connection((line) => sent.push(JSON.parse(line)), { request: () => ({}), notice: () => {}, ...side });
  return { link, sent };
};

test("answers find their questions, in whatever order they come", async () => {
  const { link, sent } = opened();
  const [one, two] = [link.ask("a", { x: 1 }), link.ask("b", {})];
  assert.deepEqual(sent[0], { jsonrpc: "2.0", id: 1, method: "a", params: { x: 1 } });
  link.read(`{"jsonrpc":"2.0","id":2,"result":"second"}`);
  link.read("a word that is no message");
  link.read("null");
  link.read(`{"jsonrpc":"2.0","id":7,"result":"to nobody"}`);
  link.read(`{"jsonrpc":"2.0","id":1,"error":{"code":-32000,"message":"no"}}`);
  assert.equal(await two, "second");
  await assert.rejects(one, (e) => e instanceof RpcError && e.code === -32000 && e.message === "no");
});

test("requests of the other side are answered, also those that nobody knows", async () => {
  const notices = [];
  const { link, sent } = opened({
    request: async (method) => {
      if (method !== "known") throw new RpcError(-32601, "unknown method");
      return { ok: true };
    },
    notice: (...what) => notices.push(what),
  });
  link.read(`{"id":"x","method":"known"}`);
  link.read(`{"id":0,"method":"fs/write_text_file","params":{}}`);
  link.read(`{"method":"session/update","params":{"a":1}}`);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(sent, [
    { jsonrpc: "2.0", id: "x", result: { ok: true } },
    { jsonrpc: "2.0", id: 0, error: { code: -32601, message: "unknown method" } },
  ]);
  assert.deepEqual(notices, [["session/update", { a: 1 }]]);
});

test("once the other side is gone whoever waits is told why, and nothing more is sent", async () => {
  const { link, sent } = opened();
  const waits = link.ask("a", {});
  link.close("it fell over");
  await assert.rejects(waits, /it fell over/);
  await assert.rejects(link.ask("b", {}), /it fell over/);
  link.tell("c", {});
  assert.equal(sent.length, 1);
});

test("a question with a time limit is given up", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { link } = opened();
  const waits = link.ask("initialize", {}, 1000);
  t.mock.timers.tick(1000);
  await assert.rejects(waits, /no answer to initialize/);
});
