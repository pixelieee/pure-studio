// Pages of the board as one PDF: each a sheet of its own size, drawn as the picture that the window makes of it, so that it looks as
// it does there. Chromium keeps the text of such a picture as text.
import { BrowserWindow, type Session, session } from "electron";
import { message, text } from "../system/input-checks.ts";
import { SCHEME } from "./run-page.ts";

/** Pictures and styles that stand in the document itself, and nothing else. */
const RULES = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
const MOST_SHEETS = 200;
/** The longest side of a sheet of a PDF, in px of a page. */
const MOST_PX = 19_000;

const ready = new Map<string, string>();
let count = 0;
let apart: Session | undefined;

/** Its own session, with nothing kept and no way out. */
async function away(): Promise<Session> {
  if (apart) return apart;
  const own = session.fromPartition("print");
  apart = own;
  own.protocol.handle(
    SCHEME,
    ({ url }) =>
      new Response(ready.get(url) ?? null, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": RULES } }),
  );
  own.setPermissionRequestHandler((_wc, _permission, answer) => answer(false));
  await own.setProxy({ proxyRules: "http://127.0.0.1:0", proxyBypassRules: "<-loopback>" });
  return own;
}

const px = (v: unknown): number => {
  if (typeof v !== "number" || !(v >= 1 && v <= MOST_PX)) throw new Error("expected a size");
  return v;
};

/** A sheet is a whole number of points, as Chromium makes it: the picture fills it, and no white is left at its edge. */
function documentOf(sheets: unknown): string {
  if (!Array.isArray(sheets) || !sheets.length || sheets.length > MOST_SHEETS) throw new Error("expected pages");
  const all = sheets.map(message).map((s) => ({ svg: text(s.svg), w: Math.ceil(px(s.w) * 0.75), h: Math.ceil(px(s.h) * 0.75) }));
  const sizes = all.map(({ w, h }, i) => `@page p${i}{size:${w}pt ${h}pt;margin:0}#p${i}{page:p${i};width:${w}pt;height:${h}pt}`);
  const drawn = all.map(
    ({ svg }, i) => `<section id="p${i}"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}"></section>`,
  );
  return `<!doctype html><meta charset="utf-8"><style>*{margin:0;print-color-adjust:exact}img{display:block;width:100%;height:100%}section{overflow:hidden;break-after:page}section:last-child{break-after:auto}${sizes.join("")}</style>${drawn.join("")}`;
}

/** `sheets`: a list of `{svg, w, h}`, the size in px. */
export async function printPages(sheets: unknown): Promise<Uint8Array> {
  const html = documentOf(sheets);
  const address = `${SCHEME}://print/${++count}`;
  ready.set(address, html);
  const from = new BrowserWindow({
    show: false,
    webPreferences: { session: await away(), javascript: false, sandbox: true, contextIsolation: true },
  });
  try {
    await from.loadURL(address);
    return await from.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  } finally {
    ready.delete(address);
    from.destroy();
  }
}
