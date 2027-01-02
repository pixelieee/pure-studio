// Prints a page that the window has made to a PDF: apart from everything else, without scripts, and with no way to load anything.
import { BrowserWindow, type PrintToPDFOptions, type Session, session } from "electron";
import { SCHEME } from "../board/run-page.ts";
import { text } from "./input-checks.ts";

/** Pictures and styles that stand in the document itself, and nothing else. */
const RULES = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";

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

/** The size of the paper and its edges are those that the page names itself. */
export async function printed(html: string, more: PrintToPDFOptions = {}): Promise<Uint8Array> {
  const address = `${SCHEME}://print/${++count}`;
  ready.set(address, html);
  const from = new BrowserWindow({
    show: false,
    webPreferences: { session: await away(), javascript: false, sandbox: true, contextIsolation: true },
  });
  try {
    await from.loadURL(address);
    return await from.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, ...more });
  } finally {
    ready.delete(address);
    from.destroy();
  }
}

const NUMBERS =
  '<div style="width:100%;text-align:center;font:8px sans-serif;color:#8a8a90"><span class="pageNumber"></span> / <span class="totalPages"></span></div>';

/** A document on paper: with the numbers of its pages, and its headings as the outline of the file. */
export const printDocument = (html: unknown): Promise<Uint8Array> =>
  printed(text(html), {
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate: NUMBERS,
    generateTaggedPDF: true,
    generateDocumentOutline: true,
  });
