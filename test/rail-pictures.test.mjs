// A message that is only a picture is told by that picture, where messages are listed.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

/** Sends pictures of these sizes and no words. */
async function send(sizes, sent) {
  await app.run(`(async () => {
    const files = new DataTransfer();
    for (const [n, [w, h]] of ${JSON.stringify(sizes)}.entries()) {
      const canvas = new OffscreenCanvas(w, h);
      const on = canvas.getContext("2d");
      on.fillStyle = ["#4466dd", "#dd8844", "#8855cc"][n % 3];
      on.fillRect(0, 0, w, h);
      files.items.add(new File([await canvas.convertToBlob()], n + ".png", { type: "image/png" }));
    }
    document.querySelector("textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: files, bubbles: true, cancelable: true }));
  })()`);
  await app.is("document.querySelectorAll('.say .thumb').length", sizes.length);
  await app.run("document.getElementById('message').focus()");
  await app.key("Enter");
  await app.is("document.querySelectorAll('.mine, .talk .thumb').length", sent);
  await app.gone(".now");
}

test("the rail shows the pictures of a message, and no empty card for one without words", async () => {
  await start("which one");
  await app.see(".end");
  await send(Array(5).fill([600, 400]), 6);
  await send([[778, 201]], 7);
  await app.is("document.querySelectorAll('.rail button').length", 3);
  await app.is("[...document.querySelectorAll('.rail button')].map((b) => b.ariaLabel).join()", "which one,图片,图片");
  // Of many, some and how many more.
  await app.is("[...document.querySelectorAll('.rail button')].map((b) => b.querySelectorAll('img').length).join()", "0,3,1");
  await app.is("document.querySelector('.rail button:nth-child(2) i').textContent", "+2");
  await app.is("document.querySelectorAll('.rail b').length", 1);
  // One alone is whole, not cut to a small box.
  const one = "document.querySelector('.rail button:nth-child(3) img')";
  await app.is(`${one}.naturalWidth > 0 && ${one}.width > 200 && Math.abs(${one}.width / ${one}.height - 778 / 201) < 0.1`, true);
});

test("a card of the rail is as wide as what it tells", async () => {
  await start("which one");
  await app.see(".end");
  for (const words of ["which two", `which ${"long ".repeat(60)}`]) {
    await app.type(words);
    await app.key("Enter");
    await app.gone(".now");
  }
  await app.is("document.querySelectorAll('.rail button').length", 3);
  // Without its answer, a short word would be all there is.
  await app.run("document.querySelectorAll('.rail small').forEach((e) => { e.style.display = 'none'; })");
  await app.is("(([a, , c]) => a.offsetWidth < 150 && c.offsetWidth === 300)(document.querySelectorAll('.rail button > span'))", true);
});
