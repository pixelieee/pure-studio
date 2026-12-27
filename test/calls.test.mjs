// What the user is asked about a call, as the agents of other makers tell of it: all of it, and nothing twice.
import assert from "node:assert/strict";
import { test } from "node:test";
import { asked, updated } from "../src/main/guests/calls.ts";

const question = (update, cwd) => asked(updated(undefined, { toolCallId: "1", ...update }), cwd);

test("a file outside the project is named once, beside the folder that it is about", () => {
  const { input, reason } = question({
    title: "C:\\home",
    kind: "other",
    rawInput: { filepath: "C:\\home\\outside.txt" },
    locations: [{ path: "C:\\home\\outside.txt" }],
  });
  assert.deepEqual([input, reason], [{ name: "C:\\home", filepath: "C:\\home\\outside.txt" }, ""]);
});

test("a file that only its place tells of is not left out", () => {
  const { input } = question({ title: "Look", kind: "other", rawInput: { deep: "yes" }, locations: [{ path: "/etc/hosts" }] });
  assert.deepEqual(input, { name: "Look", deep: "yes", files: "/etc/hosts" });
});

test("a title that is only the name of the tool is no reason; any other is", () => {
  const web = (title) => question({ title, kind: "fetch", rawInput: { url: "https://a.example" } });
  assert.deepEqual([web("webfetch").name, web("webfetch").reason], ["web_fetch", ""]);
  assert.equal(web("Read the news").reason, "Read the news");
});

test("the folder of a command is said when it is not the one of the task", () => {
  const command = (cwd) => question({ title: "`ls`", kind: "execute", rawInput: { command: "ls", cwd } }, "/project").input;
  assert.deepEqual([command("/project"), command("/elsewhere")], [{ command: "ls" }, { command: "ls", cwd: "/elsewhere" }]);
});
