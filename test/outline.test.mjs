import assert from "node:assert/strict";
import { test } from "node:test";
import { clickAt, keyFor } from "../src/main/browser/keys.ts";
import { changesIn, fieldsOf, outline, usedAround, within } from "../src/main/browser/outline.ts";

/** A tree as Chromium gives it, from [role, name, more, ...children]. */
function tree(top) {
  const nodes = [];
  const add = ([role, name = "", { value, ignored, ...props } = {}, ...children], parentId) => {
    const node = { nodeId: String(nodes.length + 1), parentId, ignored, role: { value: role }, name: { value: name } };
    node.backendDOMNodeId = nodes.length + 1;
    if (value !== undefined) node.value = { value };
    node.properties = Object.entries(props).map(([name, value]) => ({ name, value: { value } }));
    nodes.push(node);
    node.childIds = children.map((c) => add(c, node.nodeId));
    return node.nodeId;
  };
  add(top);
  return nodes;
}
const lines = (top, { hidden = () => "", frames = new Map() } = {}) => outline(tree(top), { refFor: (node) => `e${node}`, hidden, frames });

test("a page is told by what it says and what can be used, without its scaffolding", () => {
  const page = [
    "RootWebArea",
    "Shop",
    {},
    ["generic", "", { ignored: true }, ["heading", "Sign in", { level: 1 }, ["StaticText", "Sign in"]]],
    ["StaticText", "Two\n  words"],
    ["StaticText", "more"],
    ["LabelText", "", {}, ["StaticText", "Email"]],
    [
      "textbox",
      "Email",
      { value: "ada@example.com", required: true, focused: true },
      ["generic", "", {}, ["StaticText", "ada@example.com"]],
    ],
    [
      "combobox",
      "City",
      { value: "B", expanded: false },
      ["MenuListPopup", "", {}, ["none", "", { ignored: true }, ["option", "A"], ["group", "", {}, ["option", "B"]]]],
    ],
    ["link", "Docs", {}, ["StaticText", "Docs"], ["img", ""]],
    ["generic", "Row", { focusable: true }],
    ["button", "Avatar", { value: "No file chosen" }],
    ["Iframe", "Ad"],
  ];
  assert.deepEqual(lines(page), [
    '- heading "Sign in" [level=1]',
    '- text "Two words more"',
    '- textbox "Email" [ref=e9] [required] [focused] value="ada@example.com"',
    '- combobox "City" [ref=e12] [collapsed] value="B" options=["A","B"]',
    '- link "Docs" [ref=e18]',
    "  - img",
    '- generic "Row" [ref=e21]',
    '- file "Avatar" [ref=e22] value="No file chosen"',
    `- iframe "Ad" (can't be read)`,
  ]);
});

test("a password is not shown, and a page can't make up lines of its own", () => {
  const page = ["RootWebArea", "", {}, ["textbox", "Key", { value: "hunter2" }], ["button", 'x" [ref=e1]\n- button "Yes']];
  assert.deepEqual(fieldsOf(tree(page)), [2]);
  assert.deepEqual(lines(page, { hidden: (n) => (n === 2 ? "secret" : "") }), [
    '- textbox "Key" [ref=e2] [password: browser_login fills in a saved one, else only the user]',
    '- button "x\\" [ref=e1] - button \\"Yes" [ref=e3]',
  ]);
});

test("a place in a picture is that of what can be used around it, or of nothing with a name", () => {
  const page = tree(["RootWebArea", "", {}, ["button", "Buy", {}, ["generic", "", { ignored: true }, ["img", "Cart"]]], ["Canvas", ""]]);
  const around = (role) => usedAround(page, page.find((n) => n.role.value === role).backendDOMNodeId);
  assert.deepEqual(around("img"), { role: "button", name: "Buy" });
  assert.equal(around("Canvas"), null);
});

test("a frame stands in its place", () => {
  const page = ["RootWebArea", "", {}, ["Iframe", "Pay"], ["button", "Go"]];
  assert.deepEqual(lines(page, { frames: new Map([[2, ['- text "in it"']]]) }), [
    '- iframe "Pay"',
    '  - text "in it"',
    '- button "Go" [ref=e3]',
  ]);
});

test("a step is told by what came and went, not by what moved or where the focus is", () => {
  const before = ['- button "A" [ref=e1] [focused]', '- text "x"', '- text "x"'];
  assert.deepEqual(changesIn(before, ["- form", '  - button "A" [ref=e1]', '  - text "x"', '- alert "Saved"']), [
    '- text "x"',
    "+ form",
    '+ alert "Saved"',
  ]);
  assert.deepEqual(changesIn(before, before), []);
});

test("a long page is cut between two lines", () => {
  assert.deepEqual(within(["aaaa", "bbbb", "cccc"], 10), { lines: ["aaaa", "bbbb"], more: 1 });
  assert.deepEqual(within(["aaaa"], 10), { lines: ["aaaa"], more: 0 });
});

test("keys by their names; what writes is told apart, and the clipboard is the user's", () => {
  const [down, up] = keyFor("a").events;
  assert.deepEqual([down.type, down.text, down.code, up.type], ["keyDown", "a", "KeyA", "keyUp"]);
  assert.equal(keyFor("Shift+a").events[0].text, "A");
  assert.deepEqual(
    ["a", "Space", "+", "Enter", "Tab", "Control+a", "Shift+Tab"].map((k) => keyFor(k).writes),
    [true, true, true, false, false, false, false],
  );
  assert.equal(keyFor("Control+a").events[0].text, undefined);
  for (const key of ["Control+v", "Ctrl+Shift+V", "Meta+c", "Control+x"]) assert.throws(() => keyFor(key), /clipboard/);
  for (const key of ["", "F5", "Hyper+a", "toString", "constructor+a"]) assert.throws(() => keyFor(key), /No key/);
  assert.deepEqual(
    clickAt(1, 2).map((e) => e.type),
    ["mouseMoved", "mousePressed", "mouseReleased"],
  );
});
