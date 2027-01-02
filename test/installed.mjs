// Tries an app that is packed or installed, with the agent inside it and a stand-in for the service, on this computer
// only: node test/installed.mjs <program> [folder for a picture]
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { clean } from "./clean.mjs";
import { openApp } from "./window.mjs";

const program = path.resolve(process.argv[2]);
const pictures = process.argv[3];
const TEXT = "written by the agent\n";

const service = http.createServer((request, answer) => {
  let body = "";
  request.on("data", (d) => (body += d));
  request.on("end", () => {
    const { messages } = JSON.parse(body || "{}");
    if (!messages) return answer.writeHead(200, { "content-type": "application/json" }).end('{"data":[{"id":"stand-1"}]}');
    const send = (delta, finish_reason = null) =>
      answer.write(`data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
    answer.writeHead(200, { "content-type": "text/event-stream" });
    // What the agent adds after a result is a message of the user too.
    if (!messages.some((m) => m.role === "tool")) {
      const call = { name: "write", arguments: JSON.stringify({ path: "note.txt", content: TEXT }) };
      send({ role: "assistant", tool_calls: [{ index: 0, id: "c1", type: "function", function: call }] });
      send({}, "tool_calls");
    } else {
      send({ role: "assistant", content: "It is written." });
      send({}, "stop");
    }
    answer.end("data: [DONE]\n\n");
  });
});
await new Promise((ready) => service.listen(0, "127.0.0.1", ready));

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "installed-")));
const [home, project, data] = ["home", "shop", "data"].map((name) => path.join(root, name));
for (const dir of [home, project, data]) fs.mkdirSync(dir);
const stand = { api: "chat", baseURL: `http://127.0.0.1:${service.address().port}/v1`, keyEnv: "STAND_KEY" };
fs.writeFileSync(path.join(home, "config.json"), JSON.stringify({ provider: "stand", model: "stand-1", providers: { stand } }));
fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify({ projects: [project], lang: "en", theme: "light" }));
const env = { PURE_HOME: home, STAND_KEY: "made-up" };

const began = performance.now();
const app = await openApp({ program, data, env });
try {
  await app.see("textarea");
  console.log(`the message box is there after ${Math.round(performance.now() - began)} ms`);
  await app.see(".pick", "stand-1");
  console.log(`the agent inside answers after ${Math.round(performance.now() - began)} ms`);

  await app.type("write the note");
  await app.key("Enter");
  await app.see(".ask");
  assert.ok(!fs.existsSync(path.join(project, "note.txt")));
  await app.click(".ask .once");
  await app.see(".prose", "It is written.");
  assert.equal(fs.readFileSync(path.join(project, "note.txt"), "utf8"), TEXT);
  console.log("a task asked, wrote a file and ended");

  await app.call("Input.dispatchKeyEvent", { type: "keyDown", key: "`", code: "Backquote", windowsVirtualKeyCode: 192, modifiers: 2 });
  await app.until("the keyboard in the terminal", () => app.run("!!document.activeElement.closest('.shell')"));
  // The same in PowerShell and in the shells of the others.
  await app.call("Input.insertText", { text: "echo $((6*7))" });
  await app.key("Enter");
  await app.until("what it wrote", () => app.run("/^42$/m.test(document.querySelector('.xterm-rows').innerText)"));
  console.log("a terminal runs");
  if (pictures) {
    fs.mkdirSync(pictures, { recursive: true });
    await app.shot(path.join(pictures, `installed-${process.platform}.png`));
  }

  const ended = await new Promise((resolve) =>
    spawn(program, { env: { ...process.env, ...env, PURE_STUDIO_DATA: data, PURE_STUDIO_ASIDE: "1" }, stdio: "ignore" }).on(
      "exit",
      resolve,
    ),
  );
  assert.equal(ended, 0);
  await app.see("textarea");
  console.log("a second start leaves the first one alone");
} finally {
  await app.close(true);
  service.close();
}

// The workers of a swarm: pure starts them with the program that it runs on.
const node = execFileSync(program, ["-p", "process.versions.node"], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
  encoding: "utf8",
});
console.log(`Node inside: ${node.trim()}`);
clean(root);
