// The agent's own pointer, drawn into the page that it uses, so that whoever looks there sees where it is and what it
// clicks. The user's mouse has nothing to do with it. It is one element beside the page's body that takes no clicks and
// that no reader of the page is told of. Text that runs in the page's world of ours, as in scripts.ts.

/** What it is drawn in. The page can see that there is one, and nothing else. */
const TAG = "studio-pointer";
/** How long it is on its way, in ms, while somebody looks. */
export const MOVE_MS = 180;

const LOOKS = `
  :host { all: initial; position: fixed; inset: 0 auto auto 0; width: 0; height: 0; margin: 0; padding: 0; border: 0; overflow: visible;
    background: none; pointer-events: none; z-index: 2147483647; transition: translate ${MOVE_MS}ms cubic-bezier(0.3, 0.7, 0.2, 1); }
  svg { position: absolute; left: -3px; top: -2px; width: 22px; height: 24px; overflow: visible; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.35)); }
  i { position: absolute; left: -16px; top: -16px; width: 32px; height: 32px; box-sizing: border-box; border: 2px solid #1d66f0; border-radius: 50%; opacity: 0; }
  :host([data-press]) i { animation: press 0.5s ease-out; }
  @keyframes press { from { opacity: 0.9; scale: 0.3; } to { opacity: 0; scale: 1; } }
  @media (prefers-reduced-motion: reduce) { :host { transition: none; } :host([data-press]) i { animation-timing-function: steps(1); } }`;
const ARROW = "M3 2v17.2l4.6-4.3 2.9 6.7 3.1-1.3-2.9-6.6h6.3z";

/** Put it at a place of the window's page, in its pixels. True once it is there; it is on its way for as long as MOVE_MS. */
export const pointAt = (x: number, y: number): string => `(() => {
  let el = document.querySelector('${TAG}');
  if (!el) {
    el = document.createElement('${TAG}');
    el.ariaHidden = 'true';
    el.popover = 'manual';
    const root = el.attachShadow({ mode: 'closed' }), looks = new CSSStyleSheet();
    looks.replaceSync(${JSON.stringify(LOOKS)});
    root.adoptedStyleSheets = [looks];
    const make = (tag, all) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(all)) e.setAttribute(k, v); return e; };
    const svg = make('svg', { viewBox: '0 0 22 24' });
    svg.append(make('path', { d: '${ARROW}', fill: '#111', stroke: '#fff', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
    root.append(document.createElement('i'), svg);
    document.documentElement.append(el);
  }
  el.removeAttribute('data-press');
  el.removeAttribute('data-waits');
  el.style.translate = '${Math.round(x)}px ${Math.round(y)}px';
  // Above what the page has put above everything else.
  if (!el.matches(':popover-open')) el.showPopover();
  return true;
})()`;

const onIt = (what: string): string => `(() => { const el = document.querySelector('${TAG}'); if (el) { ${what} } })()`;
/** Have it wait for the user's answer. What it points at goes away under it when something is scrolled, and so does it. */
export const WAITS = onIt(`el.setAttribute('data-waits', '');
  addEventListener('scroll', () => { const el = document.querySelector('${TAG}[data-waits]'); if (el) el.remove(); }, { capture: true, once: true });`);
/** Show that it clicks. */
export const PRESSES = onIt("el.setAttribute('data-press', '')");
/** Take it out of the way of a picture, which it is once the page is drawn again; and back. */
export const HIDDEN = `(() => { const el = document.querySelector('${TAG}'); if (!el) return; el.style.visibility = 'hidden';
  return new Promise((done) => { setTimeout(done, 100); requestAnimationFrame(() => requestAnimationFrame(done)); }); })()`;
export const SHOWN = onIt("el.style.visibility = ''");
export const GONE = onIt("el.remove()");
