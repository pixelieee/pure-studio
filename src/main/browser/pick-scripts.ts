// What is asked of the element that the user pointed at. DETAILS runs in the world of our own, like all of scripts.ts;
// PARTS runs beside the scripts of the page, as only they can see what a framework keeps there, and may be lied to.
import { IS_SECRET } from "./scripts.ts";

/** Of the HTML and the words of an element, in characters. */
const HTML = 1500;
const WORDS = 200;
/** Of one attribute. */
const ATTRIBUTE = 120;
const STYLES = [
  "display",
  "position",
  "color",
  "background-color",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "padding",
  "margin",
  "border",
  "border-radius",
];

export interface Details {
  tag: string;
  /** Where it is: the address without what may hold a key. */
  at: string;
  host: string;
  selector: string;
  /** Nothing but the kind of the field is told. */
  secret: boolean;
  text: string;
  html: string;
  styles: string;
}

/** The values of fields are left out, and all of a field for a password but that it is one. */
export const DETAILS = `function () {
  const secret = ${IS_SECRET};
  const el = this.nodeType === 1 ? this : this.parentElement;
  if (!el) return { problem: 'It is not an element.' };
  const clip = (s, n) => { s = String(s).replace(/\\s+/g, ' '); return s.length > n ? s.slice(0, n) + '…' : s; };
  const nameOf = (e) => e.tagName.toLowerCase();
  const unique = (root, s) => { try { return root.querySelectorAll(s).length === 1; } catch { return false; } };
  const pathIn = (e, root) => {
    const parts = [];
    for (let at = e; at && at.nodeType === 1; at = at.parentElement) {
      if (at.id && unique(root, '#' + CSS.escape(at.id))) { parts.unshift('#' + CSS.escape(at.id)); break; }
      const same = at.parentElement ? [...at.parentElement.children].filter((c) => c.tagName === at.tagName) : [];
      parts.unshift(CSS.escape(nameOf(at)) + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(at) + 1) + ')' : ''));
      if (unique(root, parts.join(' > '))) break;
    }
    return parts.join(' > ');
  };
  const selectorOf = (e) => {
    const root = e.getRootNode();
    return (root.host ? selectorOf(root.host) + ' >>> ' : '') + pathIn(e, root);
  };
  const SECRETS = /key|token|secret|passw|auth|session|credential|signature|csrf|nonce/i;
  const PLACES = /^(href|src|action|formaction|poster|data|ping|xlink:href)$/i;
  const said = ({ name, value }) => !value ? '' : SECRETS.test(name) ? '="…"' : '="' + clip(PLACES.test(name) ? value.replace(/[?#][^]*$/, '') : /^srcset$/i.test(name) ? '…' : value, ${ATTRIBUTE}).replace(/"/g, '&quot;') + '"';
  let left = ${HTML};
  const put = (s) => { s = s.slice(0, Math.max(left, 0)); left -= s.length; return s; };
  const write = (n, deep) => {
    if (left <= 0 || deep > 40) return '';
    if (n.nodeType === 3) return put(clip(n.data, 400));
    if (n.nodeType !== 1) return '';
    const tag = nameOf(n);
    if (secret(n)) return put('<' + tag + ' type="password">');
    const kept = [...n.attributes].filter((a) => !/^(value|on.*|srcdoc|nonce)$/i.test(a.name));
    let out = put('<' + tag + kept.map((a) => ' ' + a.name + said(a)).join('') + '>');
    if (!/^(script|style|noscript|template|textarea|iframe)$/.test(tag)) for (const c of n.childNodes) out += write(c, deep + 1);
    return out + (/^(input|img|br|hr|meta|link|source)$/.test(tag) ? '' : put('</' + tag + '>'));
  };
  const hidden = secret(el), style = getComputedStyle(el), place = el.ownerDocument.location;
  const html = write(el, 0);
  return {
    tag: nameOf(el), at: place.origin === 'null' ? '' : place.origin + place.pathname, host: place.host, secret: hidden,
    selector: hidden ? '' : selectorOf(el),
    text: hidden || /^(input|textarea|select)$/i.test(el.tagName) ? '' : clip(el.innerText || el.textContent || '', ${WORDS}),
    html: left <= 0 ? html + '…' : html,
    styles: ${JSON.stringify(STYLES)}.map((s) => s + ': ' + clip(style.getPropertyValue(s), 120)).join('; '),
  };
}`;

/** The parts that a page in development is made of, the nearest first, and where that one is written: React, Vue, Svelte. */
export const PARTS = `function () {
  const names = [], word = (v) => String(v || '').slice(0, 80);
  let file = '';
  try {
    let el = this.nodeType === 1 ? this : this.parentElement, key;
    for (let e = el; e && !file; e = e.parentElement) {
      const at = e.__svelte_meta && e.__svelte_meta.loc;
      if (at) file = at.file + ':' + at.line;
      if (e.__vueParentComponent) {
        for (let c = e.__vueParentComponent; c && names.length < 5; c = c.parent) {
          const type = c.type || {};
          names.push(type.__name || type.name || 'Anonymous');
          file = file || type.__file || '';
        }
        break;
      }
      if ((key = Object.keys(e).find((k) => k.startsWith('__reactFiber$')))) {
        for (let f = e[key]; f && names.length < 5; f = f.return) {
          const type = f.type && (f.type.render || f.type.type || f.type), from = f._debugSource;
          if (typeof type === 'function' && (type.displayName || type.name)) names.push(type.displayName || type.name);
          if (from && !file) file = from.fileName + ':' + from.lineNumber;
        }
        break;
      }
    }
  } catch {}
  return { names: names.map(word), file: String(file).slice(0, 300) };
}`;
