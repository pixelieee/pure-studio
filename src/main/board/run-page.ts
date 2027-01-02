// Runs a page of the board, or a picture in an answer: each at an address of its own, where its scripts run but reach nothing.
// It is of no site, so it has no storage and can't touch the window; what it may load is what it brings along.
import { protocol, type Session, type WebContents } from "electron";
import { keyOf } from "../web/page-names.ts";

export const SCHEME = "pure-page";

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
 * Its links, and what its scripts set as the address: `#id` that is not in the page leads to that page of the board, any other nowhere. Escape goes back,
 * unless the page has a use for it. A turn of the wheel that nothing in it scrolls by is told, so that the board can move. And it
 * takes another value of a tweak (shared/tweaks.ts) where its style sheet has it. It says how it looks at this moment when the window asks: what was typed and scrolled is in that HTML too. The window decides on
 * all of this (ui/board/runs.ts).
 */
const LEADS = `<script>
// It is no part of the page: what is held of it has only what was made, and in this block no name of it is taken.
{
document.currentScript.remove();
const leads = (to) => parent.postMessage({ page: to.slice(1) }, "*");
addEventListener("click", (e) => {
  const to = e.target instanceof Element && e.target.closest("a[href]")?.getAttribute("href");
  if (typeof to !== "string" || e.defaultPrevented) return;
  if (!to.startsWith("#")) return e.preventDefault();
  if (to === "#" || document.getElementById(to.slice(1))) return;
  e.preventDefault();
  leads(to);
});
addEventListener("hashchange", () => {
  const to = location.hash;
  if (to.length < 2 || document.getElementById(to.slice(1))) return;
  // Else a script that sets the same one again would change nothing.
  history.replaceState(null, "", "#");
  leads(to);
});
addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Escape") parent.postMessage({ back: true }, "*");
  const writes = e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]");
  if (!writes && ["ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key)) parent.postMessage({ key: e.key }, "*");
});
addEventListener("wheel", (e) => {
  if (e.defaultPrevented) return;
  const goes = (at) => {
    const [y, x] = [e.deltaY, e.deltaX];
    const { overflowY } = getComputedStyle(at);
    const own = at === document.scrollingElement ? overflowY !== "hidden" : /auto|scroll/.test(overflowY);
    return own && (y < 0 ? at.scrollTop > 0 : y > 0 ? at.scrollTop + at.clientHeight < at.scrollHeight - 1 : x !== 0 && at.scrollWidth > at.clientWidth);
  };
  if (!e.ctrlKey) for (let at = e.target; at instanceof Element; at = at.parentElement) if (goes(at)) return;
  parent.postMessage({ wheel: { deltaX: e.deltaX, deltaY: e.deltaY, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey } }, "*");
}, { passive: true });
addEventListener("message", (e) => {
  if (e.source !== parent || !Array.isArray(e.data?.set)) return;
  const [name, value, where] = e.data.set.map(String);
  if (!name.startsWith("--")) return document.documentElement.setAttribute(name, value);
  let last;
  const look = (rules) => {
    for (const r of rules)
      if (r instanceof CSSLayerBlockRule) look(r.cssRules);
      else if (r instanceof CSSStyleRule && r.style.getPropertyValue(name) && r.selectorText.split(",").some((s) => s.replace(/["'\\s]/g, "") === where)) last = r;
  };
  for (const sheet of document.styleSheets) look(sheet.cssRules);
  last?.style.setProperty(name, value);
});
addEventListener("message", async (e) => {
  if (e.source !== parent || !e.data?.hold) return;
  // Numbers that count up are not to be held half-way: wait until nothing has changed for a moment, or for so long at most.
  if (e.data.hold === "at rest") {
    const from = performance.now();
    let last = from;
    const watch = new MutationObserver(() => (last = performance.now()));
    watch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    while (performance.now() - last < 300 && performance.now() - from < 1500) await new Promise((r) => setTimeout(r, 50));
    watch.disconnect();
  }
  const all = (root) => [root, ...root.querySelectorAll("*")];
  const copy = document.documentElement.cloneNode(true);
  const its = all(copy);
  all(document.documentElement).forEach((e, i) => {
    const c = its[i];
    if (e instanceof HTMLInputElement && e.type !== "password" && e.type !== "file") {
      c.setAttribute("value", e.value);
      c.toggleAttribute("checked", e.checked);
    } else if (e instanceof HTMLTextAreaElement) c.textContent = e.value;
    else if (e instanceof HTMLOptionElement) c.toggleAttribute("selected", e.selected);
    else if (e instanceof HTMLCanvasElement) {
      const { width, height } = e.getBoundingClientRect();
      const image = document.createElement("img");
      for (const { name, value } of e.attributes) if (name !== "width" && name !== "height") image.setAttribute(name, value);
      image.src = e.toDataURL();
      image.style.width = width + "px";
      image.style.height = height + "px";
      c.replaceWith(image);
    }
    if (e.scrollTop || e.scrollLeft) c.setAttribute("data-held-at", e.scrollTop + " " + e.scrollLeft);
  });
  // The data that was put into it (shared/page-data.ts) is none of how it looks.
  for (const s of copy.querySelectorAll("script[data-file]")) s.textContent = "";
  const rests = document.createElement("style");
  rests.textContent = "*,::before,::after{animation-delay:-99s!important;animation-play-state:paused!important;transition:none!important}";
  copy.querySelector("head")?.append(rests);
  parent.postMessage({ now: (document.doctype ? "<!doctype html>" : "") + copy.outerHTML }, "*");
});
}
</script>`;

/** A frame in a process of its own may learn only after its scripts have run how large it is: a page that lays itself out by that
 *  would do it for no width at all. So this comes first, and gives way to the page at `?sized` as soon as there is a size. */
const SIZED = "?sized";
const WAITS = `<!doctype html><script>
let gone = false;
const go = (late) => { if (!gone && (innerWidth || late === true)) { gone = true; location.replace("${SIZED}"); } };
addEventListener("resize", go);
setInterval(go, 10);
setTimeout(go, 1000, true);
</script>`;

/** Before the app is ready: Chromium learns of new kinds of addresses only then. */
export const announce = (): void =>
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true } }]);

/** One host for all, so that they share a process: a conversation may hold many. */
const HOST = "page";
/** The last ones, by address. One that is shown needs its document no more. */
const KEPT = 60;
/** Pages with data may be large: of more characters than this altogether only the last few are kept. */
const LARGE = { characters: 50_000_000, kept: 8 };
const ready = new Map<string, string>();
let count = 0;

/** Hold this document ready. Returns its address. `apart`: on a host and so in a process of its own, for one that is only run to
 *  see how it looks. Nobody asked for that: when it never comes to an end, nothing else is to wait for it. */
export function runPage(html: unknown, apart: unknown): string {
  if (typeof html !== "string") throw new Error("expected a page");
  count++;
  const address = `${SCHEME}://${apart === true ? `look-${count}` : HOST}/${count}`;
  ready.set(address, html);
  const size = () => [...ready.values()].reduce((n, h) => n + h.length, 0);
  while (ready.size > KEPT || (ready.size > LARGE.kept && size() > LARGE.characters)) ready.delete(ready.keys().next().value!);
  return address;
}

export const letGo = (address: string): boolean => ready.delete(address);
/** Whether a frame is at a page itself, and no longer at what comes before it. */
export const isAt = (url: string): boolean => url.startsWith(`${SCHEME}:`) && url.endsWith(SIZED);

/** What a session lets through, the window's own and that of pages that are only looked at: nothing of it needs the network, and only the window itself may ask for a right. `whole`: it may take the whole screen. */
export async function closeOff(session: Session, whole = false): Promise<void> {
  session.protocol.handle(SCHEME, ({ url }) => {
    const html = ready.get(url.replace(SIZED, ""));
    return html === undefined
      ? new Response(null, { status: 404 })
      : new Response(url.endsWith(SIZED) ? html + LEADS : WAITS, {
          headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": RULES },
        });
  });
  // Copying is a click of the user's, and so are speaking and a presentation; everything else a page may ask for is refused, the camera too.
  session.setPermissionRequestHandler((_wc, permission, answer, about) => {
    const kinds = "mediaTypes" in about ? about.mediaTypes : undefined;
    const speaks = permission === "media" && !!kinds?.length && kinds.every((k) => k === "audio");
    answer(about.isMainFrame && (permission === "clipboard-sanitized-write" || (whole && permission === "fullscreen") || speaks));
  });
  // A proxy where nothing is, for this computer's addresses too.
  await session.setProxy({ proxyRules: "http://127.0.0.1:0", proxyBypassRules: "<-loopback>" });
}

/**
 * The window shows one page of ours, and a frame in it stays at what it was given. The rules of ui/index.html would stop it
 * too, but leave an empty frame: that is why they let such an address through to here.
 */
export function keepPlace(contents: WebContents, take: (key: string) => boolean): void {
  // Who has clicked into a frame has the keyboard there. The window's own keys work all the same: `take` says whether it was one.
  contents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown" || input.isComposing || !contents.focusedFrame?.url.startsWith(`${SCHEME}:`)) return;
    const key = keyOf(input);
    if (key !== "Esc" && take(key)) e.preventDefault();
  });
  contents.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");
  contents.on("will-navigate", (e) => e.preventDefault());
  contents.on("will-frame-navigate", (e) => {
    if (!e.isMainFrame && e.url !== "about:srcdoc" && !ready.has(e.url.replace(/[?#].*/, ""))) e.preventDefault();
  });
}
