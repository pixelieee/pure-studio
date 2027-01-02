// What an agent that is to draw on the board is told of how the project looks.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { BOARD_TOOL_LIST, boardToolsWith } from "../src/main/board/board-tools.ts";
import { Access } from "../src/main/browser/access.ts";
import { ToolServer } from "../src/main/browser/server.ts";
import { aboutIn, lookOf, namedIn, toldOfStyles } from "../src/main/project/project-look.ts";
import { clientOf } from "./mcp-client.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "look-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const project = (name, files) => {
  for (const [file, text] of Object.entries(files)) {
    const place = path.join(dir, name, file);
    fs.mkdirSync(path.dirname(place), { recursive: true });
    fs.writeFileSync(place, text);
  }
  return path.join(dir, name);
};

const TOKENS = `/* ours */
:root { --space: 6px; --font: "Nunito Sans",
  sans-serif; --tide: #0b7a75; --ink: #14323b; }
:root[data-theme="dark"] { --ink: #fff; --night: #000000; }
@media (width < 600px) { :root { --tide: #ffffff } }
.card { --inner: #123456 }`;

test("the names of the whole page count, as they are at first", () => {
  assert.deepEqual(namedIn(TOKENS), [
    ["--space", "6px"],
    ["--font", '"Nunito Sans", sans-serif'],
    ["--tide", "#0b7a75"],
    ["--ink", "#14323b"],
  ]);
  assert.deepEqual(namedIn("@layer base { @theme { --color-a: oklch(0.6 0.1 200) } }"), [["--color-a", "oklch(0.6 0.1 200)"]]);
  assert.deepEqual(namedIn("$a: {"), []);
});

test("colours come first, the sheet with most of them too, and what has no room is counted", () => {
  const many = Array.from({ length: 90 }, (_, i) => [`--colour-number-${i}`, "#123456"]);
  const told = toldOfStyles(
    new Map([
      ["few.css", [["--a", "#ffffff"]]],
      [
        "sizes.css",
        [
          ["--a", "1px"],
          ["--b", "2px"],
          ["--c", "3px"],
        ],
      ],
      [
        "small.css",
        [
          ["--gap", "4px"],
          ["--a", "0 0% 98%"],
          ["--font-body", "Inter"],
          ["--b", "rgb(1 2 3)"],
        ],
      ],
    ]),
  );
  assert.equal(told, "small.css: --a: 0 0% 98%; --b: rgb(1 2 3); --font-body: Inter; --gap: 4px");
  const cut = toldOfStyles(new Map([["many.css", many]]));
  assert.ok(cut.length < 1600);
  assert.match(cut, /; and \d+ more$/);
});

test("the start of a README.md says what the project is", async () => {
  const readme = "<p align=center>\n\n# Tide\n\n[![ci](a)](b)\n![look](c)\n\nBooks surf lessons.\n";
  assert.equal(aboutIn(readme), "# Tide\n\nBooks surf lessons.");
  assert.ok(aboutIn(`# Tide\n\n${"One more line.\n".repeat(90)}`).length < 350);
  const told = await lookOf(project("about", { "README.md": readme, "a.css": TOKENS }));
  assert.match(
    told,
    /^What this project is, from its README\.md:\n# Tide\n\nBooks surf lessons\.\n\nHow the screens of this project look, from its style sheets:\na\.css: /,
  );
});

test("a project tells by its DESIGN.md, or else by its style sheets, or not at all", async () => {
  const files = { "src/tokens.css": TOKENS, "node_modules/x/x.css": ":root{--x:#111111;--y:#222222;--z:#333333}" };
  assert.equal(
    await lookOf(project("styles", files)),
    'How the screens of this project look, from its style sheets:\nsrc/tokens.css: --tide: #0b7a75; --ink: #14323b; --font: "Nunito Sans", sans-serif; --space: 6px',
  );
  const told = await lookOf(project("design", { ...files, "DESIGN.md": `# Tide\n\nCalm.\n${"A line of it.\n".repeat(400)}` }));
  assert.match(told, /^How the screens of this project look, from its DESIGN\.md:\n# Tide\n\nCalm\./);
  assert.match(told, /A line of it\.\n\(It goes on in the file\.\)$/);
  assert.equal(await lookOf(project("none", { "a.txt": "" })), "");
  assert.equal(await lookOf(path.join(dir, "gone")), "");
});

test("each process hears of its own project with the tool that draws", async () => {
  const server = new ToolServer(BOARD_TOOL_LIST, async (text) => text);
  await server.listen();
  try {
    const access = new Access(path.join(dir, "entries"), [
      {
        name: "board",
        server,
        begin: () => async () => [],
        autoApprove: "all",
        told: (task) => async (all) => boardToolsWith(all, `Look of ${task}`),
      },
    ]);
    for (const task of ["one", "two"]) {
      const { say } = await clientOf(access.give(task).flag[1]);
      const { tools } = (await (await say("tools/list")).json()).result;
      const told = Object.fromEntries(tools.map((t) => [t.name, t.description]));
      assert.ok(told.board_edit.endsWith(`\n\nLook of ${task}`));
      assert.equal(told.board_read, BOARD_TOOL_LIST[0].description);
    }
  } finally {
    server.close();
  }
});
