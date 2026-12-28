// A message that is only a picture is told by that picture, where messages are listed.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

test("the rail shows the pictures of a message, and no empty card for one without words", async () => {
  await start("which one");
  await app.see(".end");
  await app.run(`(async () => {
    const files = new DataTransfer();
    for (const [n, colour] of [[1, "#4466dd"], [2, "#dd8844"]]) {
      const canvas = new OffscreenCanvas(600, 400);
      const on = canvas.getContext("2d");
      on.fillStyle = colour;
      on.fillRect(0, 0, 600, 400);
      files.items.add(new File([await canvas.convertToBlob()], n + ".png", { type: "image/png" }));
    }
    document.querySelector("textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: files, bubbles: true, cancelable: true }));
  })()`);
  await app.is("document.querySelectorAll('.say .thumb').length", 2);
  await app.run("document.getElementById('message').focus()");
  await app.key("Enter");
  await app.is("document.querySelectorAll('.mine, .talk .thumb').length", 3);
  await app.gone(".now");
  await app.type("which two");
  await app.key("Enter");
  await app.is("document.querySelectorAll('.rail button').length", 3);
  await app.is("[...document.querySelectorAll('.rail button')].map((b) => b.ariaLabel).join()", "which one,图片,which two");
  await app.is("[...document.querySelectorAll('.rail button')].map((b) => b.querySelectorAll('img').length).join()", "0,2,0");
  await app.is("document.querySelectorAll('.rail b').length", 2);
  await app.is("document.querySelector('.rail button:nth-child(2) img').naturalWidth > 0", true);
});
