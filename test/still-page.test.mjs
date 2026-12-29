// A page of the board that is only a look says so, and one click has the agent make it work.
import { test } from "node:test";
import { app, openShared, start } from "./shared.mjs";

openShared();

const LOOK = "<style>body{margin:0;background:#fff}</style><button>Add</button>";
const page = (id, text, html) => ({ id, kind: "page", w: 500, h: 400, text, html });
const last = "[...document.querySelectorAll('.mine')].at(-1).innerText";

test("a page that is only a look can't be tried: it says so, and has the agent make it work", async () => {
  await start(
    `browse! ${JSON.stringify([
      [
        "board_edit",
        { shapes: [page("home", "Home", LOOK), page("menu", "Menu", LOOK), page("live", "Live", '<button onclick="1">Go</button>')] },
      ],
    ])}`,
  );
  await app.see(".end");
  await app.see(".page-name [aria-label='试用 Live']");
  await app.is("document.querySelectorAll('.page-name [aria-label^=试用]').length", 1);
  // The board is over the whole width then, with the conversation out of sight.
  await app.click(".widen");
  await app.click(".page-name [aria-label='单独看 Live']");
  await app.see(".one-page .leads-back", "Live");
  await app.is("!!document.querySelector('.one-page p')", false);
  await app.click(".leads-back");
  await app.click(".page-name [aria-label='单独看 Home']");
  await app.see(".one-page p", "点了没反应");
  await app.click(".one-page p button", "让这一页能用");
  await app.gone(".one-page");
  await app.see(".mine", "把白板上的「Home」做成能用的");
  await app.is(`document.querySelector(".talk").checkVisibility() && ${last}.includes("Menu")`, false);
  await app.gone(".now");
  await app.click(".page-name [aria-label='单独看 Menu']");
  await app.click(".one-page p button", "全部都做");
  await app.is(`${last}.includes("「Home」「Menu」做成")`, true);
});
