// What an agent does on the board is said in words that name the page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { drawnAs, drawnBy, drawnInAll, withNames } from "../src/ui/talk/labels/board-label.ts";
import { translator } from "../src/ui/words.ts";

const [zh, en] = [translator("zh"), translator("en")];
const edit = (...shapes) => ["mcp__pure_studio_board__board_edit", { shapes }];
const read = (input = {}) => ["mcp__pure_studio_board__board_read", input];

test("a call on the board is told by what it does and the name of its page", () => {
  let names = {};
  const all = [];
  const said = ([tool, input], t = zh) => {
    names = withNames(names, tool, input);
    const drawn = drawnBy(tool, input, names);
    all.push(drawn);
    return drawnAs(drawn, t).join(" ").trim();
  };
  assert.equal(said(edit({ id: "home", kind: "page", text: "主界面", html: "<p>" })), "设计 主界面");
  assert.equal(said(edit({ id: "home", replace: [{ old: "a", new: "b" }] })), "修改 主界面");
  assert.equal(said(read({ page: "home" })), "查看 主界面");
  assert.equal(said(read()), "查看白板");
  assert.equal(said(read(), en), "View the board");
  assert.equal(drawnInAll(all, zh), "设计 主界面", "a change of the page that was made just now is part of making it");
  assert.equal(said(edit({ id: "other", replace: [] })), "修改页面", "one from before that nobody named here");
  assert.equal(said(edit({ id: "a", kind: "box" }, { id: "n", kind: "note" })), "画示意图");
  assert.equal(said(edit({ id: "n", kind: "note", text: "x" })), "添加便签");
  assert.equal(said(["mcp__pure_studio_board__board_edit", { remove: ["a"] }]), "整理白板");
  assert.equal(said(edit({ id: "detail", kind: "page", text: "任务详情", html: "<p>" })), "设计 任务详情");
  assert.equal(drawnInAll(all, zh), "设计 主界面、任务详情");
  assert.equal(drawnInAll([drawnBy(...read(), {})], zh), "查看白板");
  assert.equal(drawnBy("mcp__github__board_edit", {}, {}), null);
  assert.equal(
    said(edit({ id: "today", kind: "page", html: "<title>Notes &amp; books</title><p>" })),
    "设计 Notes & books",
    "by its title",
  );
  assert.equal(said(edit({ id: "found", kind: "page", of: "today", start: "search" })), "设计 search", "a screen of that program");
  assert.equal(said(edit({ id: "today", kind: "page", html: "<title>New</title>" })), "设计 Notes & books", "it keeps its name");
});
