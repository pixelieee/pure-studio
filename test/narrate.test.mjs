// The switch for the reminders to say how the work goes: a setting of the agent's among those of the messages.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared } from "./shared.mjs";

openShared();

const ROW = "[...document.querySelectorAll('.setting')].find((r) => r.innerText.includes('及时回复'))";

test("progress replies are on, and turning them off is kept by the agent", async () => {
  await app.key(",", 2);
  await app.see("h1", "通用");
  await app.see(".setting", "及时回复");
  const on = `${ROW}.querySelector("[role=switch]").getAttribute("aria-checked") ?? String(${ROW}.querySelector("[role=switch]").checked)`;
  assert.equal(await app.run(on), "true");
  await app.run(`${ROW}.querySelector("[role=switch]").click()`);
  await app.is(on, "false");
  // Read anew from the agent, not from the window.
  await app.key("Escape");
  await app.gone(".setting");
  await app.key(",", 2);
  await app.is(on, "false");
  await app.run(`${ROW}.querySelector("[role=switch]").click()`);
  await app.is(on, "true");
});
