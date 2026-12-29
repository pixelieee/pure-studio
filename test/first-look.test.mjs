// A page that draws itself with scripts is seen as it looks when it runs, wherever it is shown at rest.
import assert from "node:assert/strict";
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const page = (id, html) => ({ id, kind: "page", w: 500, h: 400, text: id, html });
const draw = (...shapes) => start(`browse! ${JSON.stringify([["board_edit", { shapes }]])}`);
/** A page whose script writes how much room it has and what it can reach. */
const DRAWS = `<style>body{margin:0}main{height:400px;background:rgb(200,0,0)}</style><main></main><script>
let kept = "nothing";
try { localStorage.x = 1; kept = "something"; } catch {}
document.querySelector("main").textContent = "drawn " + innerWidth + " " + kept;
</script>`;
const inPage = (id) => `document.getElementById("page of ${id}")?.querySelector("iframe:not(.works)")?.contentDocument?.body?.innerText`;

test("a page that draws itself is there on the board without a click, and runs only once it is asked to", async () => {
  await draw(page("made", DRAWS), page("plain", "<p>as it is</p>"));
  await app.see(".end");
  await app.is(inPage("made"), "drawn 500 nothing");
  await app.is(inPage("plain"), "as it is");
  await app.is("document.querySelectorAll('.board iframe.works, .first-look').length", 0);
  // The small ones in the conversation too: they are of no site, so only their text can be looked at from here.
  await app.is(
    "[...document.querySelectorAll('.small-page iframe')].map((f) => f.srcdoc.includes('drawn 500 nothing')).join()",
    "true,false",
  );
});

test("the picture that is saved of it shows it as well", async () => {
  await draw(page("made", DRAWS));
  await app.see(".end");
  await app.is(inPage("made"), "drawn 500 nothing");
  await app.run("(window.saved = [], HTMLAnchorElement.prototype.click = function () { saved.push(this.href); })");
  const red = `new Promise((r) => {
    const look = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...a) {
      HTMLCanvasElement.prototype.toDataURL = look;
      r([...this.getContext("2d").getImageData(400, 300, 1, 1).data].join());
      return look.apply(this, a);
    };
    document.querySelector(".page-name [aria-label^='保存']").click();
    setTimeout(() => [...document.querySelectorAll(".menu:popover-open .entry")].find((e) => e.textContent.includes("PNG 1×")).click());
  })`;
  assert.equal(await app.run(red), "200,0,0,255");
});

test("one that never comes to an end is shown as it is, and the next one is there all the same", async () => {
  await draw(page("stuck", "<p>before</p><script>for (;;);</script>"), page("next", DRAWS.replace("drawn", "after")));
  await app.see(".end");
  await app.is(inPage("next"), "after 500 nothing");
  await app.is(inPage("stuck"), "before");
});
