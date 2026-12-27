// Our own functions that run beside a page, in a world of their own where its scripts can't reach them, with `this` as the
// element they are about. They are sent as text, so nothing outside of them may be used in them. None comes from a model.

/** What a function found, or why it can't be. */
export type Found<T> = T | { problem: string };

/** What kind of thing an element is, for what may be done with it. */
export interface Kind {
  /** `set`: a field whose value can't be typed, such as a date. */
  kind: "text" | "choice" | "file" | "set" | "other";
  secret: boolean;
  /** Why nothing can be written there now. */
  shut: "" | "disabled" | "readonly";
}

/** Whether an <input> takes what only the user should know. One whose letters are shown for a moment still does. */
const SECRET = `(el) => /^(input|textarea)$/i.test(el.tagName) && (el.type === 'password' ||
  /password|one-time-code/i.test(el.getAttribute('autocomplete') || '') || /passw|passcode|pwd/i.test((el.name || '') + ' ' + (el.id || '')))`;

export const KIND = `function () {
  const tag = String(this.tagName || '').toLowerCase(), type = tag === 'input' ? String(this.type).toLowerCase() : '';
  const kind = tag === 'select' ? 'choice' : type === 'file' ? 'file'
    : ['date', 'time', 'datetime-local', 'month', 'week', 'color', 'range'].includes(type) ? 'set'
    : tag === 'textarea' || this.isContentEditable || (type && !['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'hidden'].includes(type)) ? 'text' : 'other';
  return { kind, secret: (${SECRET})(this), shut: this.matches && this.matches(':disabled') ? 'disabled' : this.readOnly ? 'readonly' : '' };
}`;

/** The element that has the keyboard, inside of others too. */
const ACTIVE = `(doc) => {
  let el = doc.activeElement;
  for (;;) {
    let inner = el && el.shadowRoot && el.shadowRoot.activeElement;
    if (!inner && el && /^i?frame$/i.test(el.tagName)) { try { inner = el.contentDocument && el.contentDocument.activeElement; } catch {} }
    if (!inner) return el;
    el = inner;
  }
}`;

/** Whether what is typed now goes into a secret, or into a frame that can't be looked into. */
export const GUARDED = `(() => {
  const el = (${ACTIVE})(document);
  if (!el) return false;
  if (/^i?frame$/i.test(el.tagName)) { try { return !el.contentDocument; } catch { return true; } }
  return (${SECRET})(el);
})()`;

/** The place in the element where a click meets it and nothing else, once it stands still. In the pixels of the page. */
export const POINT = `async function () {
  const doc = this.ownerDocument, view = doc.defaultView;
  const frame = () => new Promise((r) => { const t = setTimeout(r, 100); view.requestAnimationFrame(() => { clearTimeout(t); r(); }); });
  const place = () => { const b = this.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].join(); };
  const until = performance.now() + 1500;
  for (let was = ''; was !== place() && performance.now() < until;) { was = place(); await frame(); }
  const up = (n) => n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
  const own = (n) => { for (; n; n = up(n)) if (n === this) return true; return false; };
  const label = this.labels && [...this.labels];
  const at = (x, y) => { let hit = doc.elementFromPoint(x, y); for (;;) { const inner = hit && hit.shadowRoot && hit.shadowRoot.elementFromPoint(x, y); if (!inner || inner === hit) return hit; hit = inner; } };
  let cover = null;
  for (const el of [this, ...(label || [])])
    for (const b of el.getClientRects()) {
      const [l, t, r, d] = [Math.max(0, b.left), Math.max(0, b.top), Math.min(view.innerWidth, b.right), Math.min(view.innerHeight, b.bottom)];
      if (r - l < 1 || d - t < 1) continue;
      for (const fy of [0.5, 0.25, 0.75]) for (const fx of [0.5, 0.25, 0.75]) {
        let x = l + (r - l) * fx, y = t + (d - t) * fy;
        const hit = at(x, y);
        if (!hit) continue;
        if (!own(hit) && !(label || []).some((n) => n.contains(hit))) { cover = cover || hit; continue; }
        for (let w = view; w !== w.top; w = w.parent) {
          let holder = null; try { holder = w.frameElement; } catch {}
          if (!holder) break;
          const o = holder.getBoundingClientRect(), s = w.parent.getComputedStyle(holder);
          x += o.left + holder.clientLeft + parseFloat(s.paddingLeft); y += o.top + holder.clientTop + parseFloat(s.paddingTop);
        }
        return { x, y };
      }
    }
  if (!cover) return { problem: 'It has no place on the page where it can be clicked.' };
  const says = String(cover.getAttribute('aria-label') || cover.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
  return { problem: 'Something else lies over it: <' + cover.tagName.toLowerCase() + '>' + (says ? ' ' + JSON.stringify(says) : '') + '.' };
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
  return plain(now) === plain(typed) ? '' : plain(now).slice(0, 200) || 'nothing';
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

/** How far down the page is, in pixels. */
export const TOP = "(document.scrollingElement || document.documentElement).scrollTop";

/** Where the page is scrolled to, once it has moved from `top` and stands still, or does not move: in screens, "2 of 5". */
export const scrolledFrom = (top: number, wait: number): string => `new Promise((done) => {
  const el = document.scrollingElement || document.documentElement, began = performance.now();
  let was = -1;
  const look = () => {
    const waits = performance.now() - began < (el.scrollTop === ${Number(top)} ? ${Number(wait)} : 1500);
    if (waits && (was !== el.scrollTop || was === ${Number(top)})) { was = el.scrollTop; return void setTimeout(look, 50); }
    done([el.scrollTop / innerHeight + 1, el.scrollHeight / innerHeight].map((n) => Math.round(n * 10) / 10));
  };
  look();
})`;

/** The page's document has been read to its end. */
export const PARSED = `new Promise((done) => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', () => done()) : done()))`;
