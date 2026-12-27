// Our own functions that run beside a page, in a world of their own where its scripts can't reach them, with `this` as the
// element they are about. They are sent as text, so nothing outside of them may be used in them. None comes from a model.

/** What a function found, or why it can't be. */
export type Found<T> = T | { problem: string };

/** What kind of thing an element is, for what may be done with it. */
export interface Kind {
  /** `set`: a field whose value can't be typed, such as a date. */
  kind: "text" | "choice" | "file" | "set" | "other";
  secret: boolean;
  /** Its letters are not shown now. */
  dots: boolean;
  empty: boolean;
  /** Why nothing can be written there now. */
  shut: "" | "disabled" | "readonly";
}

const FOR_SECRETS = /password|one-time-code/i;
const NAMED_SO = /passw|passcode|pwd/i;
/** Whether an <input> takes what only the user should know, by its attributes. One whose letters are shown for a moment still does. */
export const isSecret = (type: string, autocomplete: string, name: string, id: string): boolean =>
  type.toLowerCase() === "password" || FOR_SECRETS.test(autocomplete) || NAMED_SO.test(`${name} ${id}`);
/** The same in the page. */
export const IS_SECRET = `(el) => /^(input|textarea)$/i.test(el.tagName) && (el.type === 'password' ||
  ${FOR_SECRETS}.test(el.getAttribute('autocomplete') || '') || ${NAMED_SO}.test((el.name || '') + ' ' + (el.id || '')))`;

export const KIND = `function () {
  const tag = String(this.tagName || '').toLowerCase(), type = tag === 'input' ? String(this.type).toLowerCase() : '';
  const kind = tag === 'select' ? 'choice' : type === 'file' ? 'file'
    : ['date', 'time', 'datetime-local', 'month', 'week', 'color', 'range'].includes(type) ? 'set'
    : tag === 'textarea' || this.isContentEditable || (type && !['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'hidden'].includes(type)) ? 'text' : 'other';
  return { kind, secret: (${IS_SECRET})(this), dots: type === 'password', empty: !this.value, shut: this.matches && this.matches(':disabled') ? 'disabled' : this.readOnly ? 'readonly' : '' };
}`;

/** The element of a document that has the keyboard, inside of others too. For one in a frame it is the frame. */
const ACTIVE = `(doc) => {
  let el = doc.activeElement;
  for (;;) {
    const inner = el && el.shadowRoot && el.shadowRoot.activeElement;
    if (!inner) return el;
    el = inner;
  }
}`;

/** That element. */
export const HOLDER = `(${ACTIVE})(document)`;
export const SECRET = `function () { return (${IS_SECRET})(this); }`;

/** Wait until an element stands still, but not for ever. */
const STILL = `async (el) => {
  const view = el.ownerDocument.defaultView;
  const frame = () => new Promise((r) => { const t = setTimeout(r, 100); view.requestAnimationFrame(() => { clearTimeout(t); r(); }); });
  const place = () => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].join(); };
  const until = performance.now() + 1500;
  for (let was = ''; was !== place() && performance.now() < until;) { was = place(); await frame(); }
}`;
/** The element at a place of a document, inside of others too. */
const HIT = `(doc, x, y) => { let hit = doc.elementFromPoint(x, y); for (;;) { const inner = hit && hit.shadowRoot && hit.shadowRoot.elementFromPoint(x, y); if (!inner || inner === hit) return hit; hit = inner; } }`;
/** Why an element can't be clicked, by what lies over it. */
const COVERED = `(cover) => {
  if (!cover) return { problem: 'It has no place on the page where it can be clicked.' };
  const says = String(cover.getAttribute('aria-label') || cover.innerText || '').replace(/\\s+/g, ' ').trim();
  return { problem: 'Something else lies over it: <' + cover.tagName.toLowerCase() + '>' + (says ? ' ' + JSON.stringify(says.length > 80 ? says.slice(0, 79) + '…' : says) : '') + '.' };
}`;

/** The place in the element where a click meets it and nothing else, once it stands still. In the pixels of its document. */
export const POINT = `async function () {
  const doc = this.ownerDocument, view = doc.defaultView;
  await (${STILL})(this);
  const up = (n) => n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
  const own = (n) => { for (; n; n = up(n)) if (n === this) return true; return false; };
  const label = this.labels && [...this.labels];
  let cover = null;
  for (const el of [this, ...(label || [])])
    for (const b of el.getClientRects()) {
      const [l, t, r, d] = [Math.max(0, b.left), Math.max(0, b.top), Math.min(view.innerWidth, b.right), Math.min(view.innerHeight, b.bottom)];
      if (r - l < 1 || d - t < 1) continue;
      for (const fy of [0.5, 0.25, 0.75]) for (const fx of [0.5, 0.25, 0.75]) {
        const x = l + (r - l) * fx, y = t + (d - t) * fy;
        const hit = (${HIT})(doc, x, y);
        if (!hit) continue;
        if (!own(hit) && !(label || []).some((n) => n.contains(hit))) { cover = cover || hit; continue; }
        return { x, y };
      }
    }
  return (${COVERED})(cover);
}`;

/** Where the content of a frame begins in the document around it, and how much larger it is drawn there. */
const INSET = `(el) => {
  const b = el.getBoundingClientRect(), s = el.ownerDocument.defaultView.getComputedStyle(el);
  const [sx, sy] = [b.width / el.offsetWidth || 1, b.height / el.offsetHeight || 1];
  return { x: b.left + (el.clientLeft + parseFloat(s.paddingLeft)) * sx, y: b.top + (el.clientTop + parseFloat(s.paddingTop)) * sy, sx, sy };
}`;
/** A place in the document of a frame as one of the document around it, with the frame as `this`. It is brought into sight. */
export const OUTSIDE = `async function (x, y) {
  const doc = this.ownerDocument, view = doc.defaultView;
  const place = async () => { await (${STILL})(this); const f = (${INSET})(this); return { x: f.x + x * f.sx, y: f.y + y * f.sy }; };
  let at = await place();
  if (at.x < 0 || at.y < 0 || at.x >= view.innerWidth || at.y >= view.innerHeight) {
    view.scrollBy({ left: at.x - view.innerWidth / 2, top: at.y - view.innerHeight / 2, behavior: 'instant' });
    at = await place();
  }
  const hit = (${HIT})(doc, at.x, at.y);
  return hit === this ? at : (${COVERED})(hit);
}`;

/** What is at a place of a document: an expression for the element. */
export const at = (x: number, y: number): string => `(${HIT})(document, ${Number(x)}, ${Number(y)})`;
/** A place in the document around a frame as one of the frame's, with the frame as `this`. */
export const INSIDE = `function (x, y) { const f = (${INSET})(this); return { x: (x - f.x) / f.sx, y: (y - f.y) / f.sy }; }`;

/** The same as numbers: the frame's place, and by how much it is drawn larger. */
export const INSET_OF = `function () { return (${INSET})(this); }`;

/**
 * The site of a document when all around it is of the same one, up to the page; else "". The document is asked, not its
 * address: one in a sandbox is of no site, whatever its address says.
 */
const SITE = `(el) => {
  const own = el.ownerDocument.defaultView;
  try { for (let w = own; w !== w.parent; w = w.parent) if (w.parent.origin !== own.origin) return ''; } catch { return ''; }
  return own.origin;
}`;
export const SITE_OF = `function () { return (${SITE})(this); }`;

/**
 * Put a part of a login into a field, if the page is of this site still, and a password only where its letters are not
 * shown. All in one go: nothing of the page runs in between.
 */
export const FILL = `function (value, site, part) {
  const problem = 'The page has changed. Read it again.';
  if (!this.isConnected || (${SITE})(this) !== site || part !== 'code' && (this.type === 'password') !== (part === 'password')) return { problem };
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(this, value);
  for (const type of ['input', 'change']) this.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
  return {};
}`;

/** After the click: choose all that is in the field, so that what comes takes its place. Whether it has the keyboard. */
export const TAKE = `function () {
  const holds = () => { for (let n = (${ACTIVE})(this.ownerDocument); n; n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null) if (n === this) return true; return false; };
  if (!holds()) this.focus({ preventScroll: true });
  if (!holds()) return false;
  if (typeof this.select === 'function') this.select();
  else { const range = this.ownerDocument.createRange(); range.selectNodeContents(this); const s = this.ownerDocument.defaultView.getSelection(); s.removeAllRanges(); s.addRange(range); }
  return true;
}`;

/** What is in the field, when it is not what was typed; "" when it is. */
export const DIFFERS = `function (typed) {
  const plain = (s) => String(s).replace(/\\s+/g, ' ').trim();
  const now = this.isContentEditable ? this.innerText : String(this.value);
  const is = plain(now);
  return is === plain(typed) ? '' : (is.length > 200 ? is.slice(0, 199) + '…' : is) || 'nothing';
}`;

/** Choose an entry of a <select> by its words. */
export const CHOOSE = `function (words) {
  const all = [...this.options], plain = (s) => s.replace(/\\s+/g, ' ').trim();
  const one = all.find((o) => plain(o.label) === plain(words)) || all.find((o) => o.value === words);
  if (!one) return { problem: 'It has no such option. It has ' + JSON.stringify(all.slice(0, 25).map((o) => plain(o.label))) + '.' };
  if (one.disabled) return { problem: 'This option can\\'t be chosen now.' };
  one.selected = true;
  for (const type of ['input', 'change']) this.dispatchEvent(new Event(type, { bubbles: true }));
  return {};
}`;

/** Give a value to a field that is not typed into. */
export const SET = `function (value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(this, value);
  if (this.value.toLowerCase() !== value.toLowerCase()) return { problem: 'A field of the type ' + this.type + ' does not take this value.' };
  for (const type of ['input', 'change']) this.dispatchEvent(new Event(type, { bubbles: true }));
  return {};
}`;

/** How many clicks a document has got. Chromium counts them, whatever the page does with them. */
export const PRESSED = "performance.eventCounts.get('pointerdown') || 0";
/** Whether it has got more than that, now or in a moment. */
export const pressedSince = (count: number): string => `new Promise((done) => {
  const began = performance.now();
  const look = () => ((${PRESSED}) > ${Number(count)} ? done(true) : performance.now() - began > 300 ? done(false) : void setTimeout(look, 20));
  look();
})`;

/**
 * Where the page is once the wheel was turned and it stands still: in screens, "2 of 5". The page moves in the next frame
 * that it draws, and out of sight it draws one or two in a second. So no time is set: it stands still when it says that a
 * scroll has ended, or, as one that could not move says nothing, when a frame shows the place of the one before.
 */
export const SCROLLED = `new Promise((done) => {
  const el = document.scrollingElement || document.documentElement;
  const tell = () => done([el.scrollTop / innerHeight + 1, el.scrollHeight / innerHeight].map((n) => Math.round(n * 10) / 10));
  document.addEventListener("scrollend", tell, { once: true });
  let was = -1;
  const frame = () => {
    if (el.scrollTop === was) return tell();
    was = el.scrollTop;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})`;

/** The page's document has been read to its end. */
export const PARSED = `new Promise((done) => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', () => done()) : done()))`;
