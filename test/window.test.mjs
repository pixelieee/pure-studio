// The window itself: no way out of it, its looks, its focus.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, project, start } from "./shared.mjs";

openShared();

test("the page has no Node and no way out", async () => {
  assert.deepEqual(await app.run("[typeof require, typeof process, Object.keys(window.studio).sort().join()]"), [
    "undefined",
    "undefined",
    "aboutCommit,actPage,adoptTask,agentStanding,answerAsk,ask,boot,branches,bringSignIns,bringSkills,changeComments,changes,clearPages,closeShell,commandOutput,commit,drawnShell,dropLogin,dropProject,dropSignIns,findFiles,findSkills,goPage,guestTasks,keepAwake,keepBoard,keepKeys,lastPages,lendOnce,list,localServers,mark,notify,onAsk,onBoard,onCalled,onComments,onComputer,onNews,onPage,onSaved,onShell,openOutside,openShell,otherAgents,ownPage,pageOf,paste,pathOf,pickFolder,pickOnPage,pickProject,picturePage,pictureProgram,placePage,printDocument,printPages,read,readBoard,readComments,readData,readSignIns,reveal,revealOwn,revealSaved,runPage,save,saveFolder,saveLogin,savedLogins,send,showProgram,signInAgent,signInAlone,signInSources,signOutAgent,sizeShell,skillSources,start,stillPage,stop,stopSignIn,switchBranch,takeBack,typeLogin,undo,write,writeShell",
  ]);
  assert.match(await app.run("window.studio.start('x', 'C:/').catch(e => e.message)"), /not one of your projects/);
  assert.match(await app.run("window.studio.list('C:/', '').catch(e => e.message)"), /not one of your projects/);
  assert.match(await app.run(`window.studio.read(${JSON.stringify(project)}, "../x").catch(e => e.message)`), /not in this project/);
  assert.match(await app.run("window.studio.goPage('x', 'file:///C:/', true, 'x').catch(e => e.message)"), /not a web address/);
  await app.is("window.open('file:///C:/') === null", true);
  await app.run("location.href = 'https://example.com/'; new Promise(r => requestAnimationFrame(r))");
  assert.match(await app.run("location.href"), /index\.html$/);
});

test("our own type and colours are in place", async () => {
  await app.see("textarea");
  const style = (selector, name) => app.run(`getComputedStyle(document.querySelector("${selector}")).${name}`);
  for (const selector of ["body", "nav button", "textarea"]) assert.match(await style(selector, "fontFamily"), /^Geist/, selector);
  assert.equal(await style("body", "backgroundColor"), "rgb(28, 28, 31)");
  assert.equal(await style("body", "color"), "rgb(243, 243, 244)");
  await app.is("document.fonts.ready.then(f => [...f].filter(x => x.status === 'loaded').length > 0)", true);
});

test("on the new-task page the message box stands below the word, in the smallest window too", async () => {
  await app.key("n", 2);
  await app.see("h1", "接下来做什么");
  const gap = () =>
    app.run(
      "document.querySelector('.ideas').getBoundingClientRect().top - document.querySelector('.word path').getBoundingClientRect().bottom",
    );
  assert.ok((await gap()) > 0);
  await app.call("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  try {
    await app.until("the small page", () => app.run("innerHeight === 480"));
    assert.ok((await gap()) > 0);
  } finally {
    await app.call("Emulation.clearDeviceMetricsOverride");
  }
});

test("the ring around what has the focus is for the Tab key, not for a click", async () => {
  await start("which ring");
  await app.see(".end");
  const ring = "getComputedStyle(document.activeElement).outlineStyle";
  await app.run("document.querySelector('header .aside').focus()");
  // As when the user takes a picture of the screen after a click.
  await app.key("Shift");
  await app.is(ring, "none");
  await app.key("Tab");
  await app.is(ring, "solid");
  // Soft, and of no colour.
  await app.is("getComputedStyle(document.activeElement).outlineWidth", "3px");
  const [r, g, b, a] = (await app.run("getComputedStyle(document.activeElement).outlineColor")).match(/[\d.]+/g).map(Number);
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 8 && a < 0.5, [r, g, b, a].join());
  await app.run("document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await app.is(ring, "none");
});

test("a menu of the title bar leaves the page its clicks: nothing that is open drags the window", async () => {
  await start("which menu");
  await app.click("header .title");
  await app.see(".menu:popover-open");
  const drag = (part) => app.run(`getComputedStyle(document.querySelector(".menu:popover-open"), ${part}).webkitAppRegion`);
  assert.deepEqual([await drag("null"), await drag("'::backdrop'")], ["no-drag", "no-drag"]);
  await app.key("Escape");
  await app.gone(".menu:popover-open");
});

test("a way to begin is written into the message box, not sent", async () => {
  await app.click("nav .row", "新任务");
  await app.click(".ideas button", "未提交");
  await app.is("document.querySelector('textarea').value", "审查未提交的改动");
  await app.is("document.activeElement.tagName", "TEXTAREA");
  await app.see("h1", "接下来做什么");
});
