// Runs a page of the board: one document at a time, at an address of its own, where its scripts run but reach nothing.
// It is of no site, so it has no storage and can't touch the window; what it may load is what it brings along.
import { protocol, type Session, type WebContents } from "electron";

const SCHEME = "pure-page";

/** What the page may do, said with each answer: run what stands in it. */
const RULES = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "font-src data:",
  "media-src data:",
  "form-action 'none'",
  "base-uri 'none'",
  "sandbox allow-scripts allow-forms",
].join("; ");

/**
 * Its links: one to `#id` that is not in the page leads to that page of the board, any other nowhere. Escape goes back,
 * unless the page has a use for it. The window decides on both (ui/board/one-page.tsx).
 */
const LEADS = `<script>
addEventListener("click", (e) => {
  const to = e.target instanceof Element && e.target.closest("a[href]")?.getAttribute("href");
  if (typeof to !== "string" || e.defaultPrevented) return;
  if (!to.startsWith("#")) return e.preventDefault();
  if (to === "#" || document.getElementById(to.slice(1))) return;
  e.preventDefault();
  parent.postMessage({ page: to.slice(1) }, "*");
});
addEventListener("keydown", (e) => e.key === "Escape" && !e.defaultPrevented && parent.postMessage({ back: true }, "*"));
</script>`;

/** Before the app is ready: Chromium learns of new kinds of addresses only then. */
export const announce = (): void =>
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true } }]);

let count = 0;
let shown = { host: "", html: "" };

/** Hold this document ready in place of the last one. Returns its address. */
export function runPage(html: unknown): string {
  if (typeof html !== "string") throw new Error("expected a page");
  shown = { host: `p${++count}`, html };
  return `${SCHEME}://${shown.host}/`;
}

/** What the window's own session lets through: nothing of it needs the network, and only the window itself may ask for a right. */
export async function closeOff(session: Session): Promise<void> {
  session.protocol.handle(SCHEME, ({ url }) =>
    new URL(url).host === shown.host
      ? new Response(shown.html + LEADS, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": RULES } })
      : new Response(null, { status: 404 }),
  );
  // Copying is a click of the user's, and so is speaking; everything else a page may ask for is refused, the camera too.
  session.setPermissionRequestHandler((_wc, permission, answer, about) => {
    const kinds = "mediaTypes" in about ? about.mediaTypes : undefined;
    const speaks = permission === "media" && !!kinds?.length && kinds.every((k) => k === "audio");
    answer(about.isMainFrame && (permission === "clipboard-sanitized-write" || speaks));
  });
  // A proxy where nothing is, for this computer's addresses too.
  await session.setProxy({ proxyRules: "http://127.0.0.1:0", proxyBypassRules: "<-loopback>" });
}

/**
 * The window shows one page of ours, and a frame in it stays at what it was given. The rules of ui/index.html would stop it
 * too, but leave an empty frame: that is why they let such an address through to here.
 */
export function keepPlace(contents: WebContents): void {
  contents.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");
  contents.on("will-navigate", (e) => e.preventDefault());
  contents.on("will-frame-navigate", (e) => {
    if (!e.isMainFrame && e.url !== "about:srcdoc" && !e.url.startsWith(`${SCHEME}://${shown.host}/`)) e.preventDefault();
  });
}
