// The server that gives an agent the tools of the app: the protocol, who is let in, and what is left once it is over.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { Access } from "../src/main/browser/access.ts";
import { ToolServer } from "../src/main/browser/server.ts";
import { TOOLS } from "../src/main/browser/tool-list.ts";
import { clientOf } from "./mcp-client.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "access-"));
const server = new ToolServer(TOOLS, async (text) => text.replaceAll("hunter2", "[out]"), 50);
/** Each client's calls, by its task. */
const clients = [];
let stuck;
let goesOn;
const begin = (task) => {
  const calls = [];
  clients.push({ task, calls });
  return async (name, input, signal) => {
    calls.push(name);
    if (input.url === "wait") {
      const aborted = new Promise((resolve) => signal.addEventListener("abort", resolve));
      stuck?.();
      await aborted;
      calls.push("aborted");
    }
    if (input.url === "long")
      await new Promise((resolve) => {
        goesOn = resolve;
      });
    if (input.url === "bad") throw new Error("no such place");
    if (input.url === "tells") return [{ type: "text", text: "it is hunter2" }];
    if (input.url === "cries") throw new Error("not hunter2");
    return [{ type: "text", text: `${task} ${name}` }];
  };
};
const own = (name, more) => ({ name, server, begin, autoApprove: "readOnly", ...more });
const access = new Access(dir, [own("pages")]);
assert.equal(access.give("early"), null, "nothing is given before it listens");
await server.listen();
after(() => {
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("each text of a result and of an error passes the last place", async () => {
  const { call } = await clientOf(access.give("last").flag[1]);
  assert.equal((await call("browser_open", { url: "tells" })).content[0].text, "it is [out]");
  assert.deepEqual(await call("browser_open", { url: "cries" }), { content: [{ type: "text", text: "not [out]" }], isError: true });
});

test("a call that waits for the user shows life meanwhile, and its answer is whole", async () => {
  const { say } = await clientOf(access.give("waits").flag[1]);
  const reply = await say("tools/call", { name: "browser_open", arguments: { url: "long" } });
  const parts = reply.body.pipeThrough(new TextDecoderStream())[Symbol.asyncIterator]();
  let text = (await parts.next()).value;
  assert.match(text, /^ +$/);
  goesOn();
  for await (const more of parts) text += more;
  assert.equal(JSON.parse(text).result.content[0].text, "waits browser_open");
});

test("an agent is told of the tools, and each client of a task is one of its own", async () => {
  const given = access.give("a");
  assert.equal(given.flag[0], "--mcp-config");
  const one = await clientOf(given.flag[1]);
  assert.equal(one.began.result.protocolVersion, "2025-11-25");
  assert.deepEqual((await (await one.say("ping")).json()).result, {});
  const { tools } = (await (await one.say("tools/list")).json()).result;
  assert.deepEqual(
    tools.filter((t) => t.annotations.readOnlyHint).map((t) => t.name),
    ["browser_read", "browser_login", "browser_scroll", "browser_screenshot"],
    "only what changes nothing may run unasked",
  );
  assert.ok(JSON.stringify(tools).length < 5000, "each request to a model carries them");
  assert.equal(await one.use("browser_read"), "a browser_read");
  await assert.rejects(one.use("browser_open", { url: "bad" }), /^Error: no such place$/);
  assert.equal((await (await one.say("tools/call", { name: "shell" })).json()).error.code, -32602);
  assert.equal((await (await one.say("resources/list")).json()).error.code, -32601);
  const two = await clientOf(given.flag[1]);
  await two.use("browser_read");
  assert.deepEqual(clients.slice(-2), [
    { task: "a", calls: ["browser_read", "browser_open"] },
    { task: "a", calls: ["browser_read"] },
  ]);
  given.end();
});

test("nobody gets in without the secret, by another name of this computer, or from a web page", async () => {
  const given = access.give("b");
  const { url, headers, say } = await clientOf(given.flag[1]);
  const to = new URL(url);
  assert.equal(to.hostname, "127.0.0.1");
  const status = (more, body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }), method = "POST") =>
    new Promise((resolve, reject) => {
      const q = http.request(
        {
          host: to.hostname,
          port: to.port,
          path: to.pathname,
          method,
          headers: { "content-type": "application/json", ...headers, ...more },
        },
        (a) => resolve(a.resume().statusCode),
      );
      q.on("error", reject).end(body);
    });
  assert.equal(await status({}), 200);
  assert.equal(await status({ Authorization: "" }), 401);
  assert.equal(await status({ Authorization: "Bearer 00" }), 401);
  assert.equal(await status({ host: `localhost:${to.port}` }), 403);
  assert.equal(await status({ host: `evil.example:${to.port}` }), 403);
  assert.equal(await status({ origin: "http://localhost:3000" }), 403);
  assert.equal(await status({ origin: "null" }), 403);
  assert.equal(await status({ "content-type": "text/plain" }), 415);
  assert.equal(await status({}, "{"), 400);
  assert.equal(await status({}, "", "GET"), 405);
  assert.equal((await say("ping", {}, { "mcp-session-id": "0" })).status, 404);
  given.end();
});

test("once the process is gone, its secret is worth nothing, its file is gone and what was under way ends", async () => {
  const other = access.give("d");
  const given = access.give("c");
  const file = given.flag[1];
  assert.ok(!fs.readFileSync(other.flag[1], "utf8").includes((await clientOf(file)).headers.Authorization));
  const client = await clientOf(file);
  const { calls } = clients.at(-1);
  const begun = new Promise((resolve) => {
    stuck = resolve;
  });
  const waits = client.use("browser_open", { url: "wait" });
  await begun;
  given.end();
  await waits;
  assert.deepEqual(calls, ["browser_open", "aborted"]);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await client.say("ping")).status, 401);
  assert.equal((await (await clientOf(other.flag[1])).say("ping")).status, 200);
  other.end();
});

test("a process is told of each server that listens and is switched on, with what each declares and a secret for each", async () => {
  let on = false;
  const two = new Access(dir, [
    own("pages", { askInPlan: ["browser_open"], on: () => on }),
    own("more", { autoApprove: "all" }),
    own("deaf", { server: new ToolServer(TOOLS) }),
  ]);
  const toldTo = ({ flag }) => JSON.parse(fs.readFileSync(flag[1], "utf8")).mcpServers;
  const without = two.give("f");
  assert.deepEqual(Object.keys(toldTo(without)), ["more"]);
  without.end();
  on = true;
  const given = two.give("f");
  const { pages, more, ...rest } = toldTo(given);
  assert.deepEqual(rest, {});
  assert.deepEqual(
    [pages.autoApprove, pages.askInPlan, more.autoApprove, more.askInPlan],
    ["readOnly", ["browser_open"], "all", undefined],
  );
  assert.notEqual(pages.headers.Authorization, more.headers.Authorization);
  const client = await clientOf(given.flag[1], "more");
  assert.equal(await client.use("browser_read"), "f browser_read");
  given.end();
  assert.equal((await client.say("ping")).status, 401);
});

test("a call that is taken back ends", async () => {
  const given = access.give("e");
  const client = await clientOf(given.flag[1]);
  const { calls } = clients.at(-1);
  const begun = new Promise((resolve) => {
    stuck = resolve;
  });
  const waits = client.use("browser_open", { url: "wait" });
  await begun;
  // The third message of this client: after the greeting and the call.
  await client.say("notifications/cancelled", { requestId: 2 });
  await waits;
  assert.deepEqual(calls, ["browser_open", "aborted"]);
  given.end();
});
