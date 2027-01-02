// A part of a page with another look: in its HTML, and right where it is drawn, so that the page need not be drawn anew. It is
// written where a person would write it: in the element itself, or for all of its kind in the rule of their class.
import { changedPart, elementOf, type Part } from "../pick.ts";
import { ruleIn, type Styles, withRule } from "./rule.ts";

/** The parts of a page that carry the same classes as one of them. */
export interface Kind {
  selector: string;
  all: HTMLElement[];
}

/** Null where it has no class. One that is alone with all of its classes, such as the tab that is open, goes by the first of them
 *  that it shares. */
export function kindOf(e: Element): Kind | null {
  const names = [...e.classList].map((c) => `.${CSS.escape(c)}`);
  if (!names.length) return null;
  const kind = (selector: string): Kind => ({ selector, all: [...e.ownerDocument.querySelectorAll<HTMLElement>(selector)] });
  const all = kind(names.join(""));
  return all.all.length > 1 ? all : (names.map(kind).find((k) => k.all.length > 1) ?? all);
}

const put = ({ style }: HTMLElement, styles: Styles, firm: boolean): void => {
  for (const [name, value] of Object.entries(styles)) style.setProperty(name, value, firm ? "important" : "");
};

/** As it was before, when what this returns is called. */
function keeping(e: Element): () => void {
  const was = e.getAttribute("style");
  return () => (was === null ? e.removeAttribute("style") : e.setAttribute("style", was));
}

/** Shows a look without writing it anywhere, as long as it is still being chosen. What it returns takes it away. */
export function tryOn(all: readonly HTMLElement[], styles: Styles): () => void {
  const back = all.map(keeping);
  for (const e of all) put(e, { ...styles, transition: "none" }, true);
  return () => {
    for (const f of back) f();
  };
}

/** Whether nothing else in the page decides otherwise. */
function holds(e: HTMLElement, styles: Styles): boolean {
  const look = () => {
    const is = e.ownerDocument.defaultView!.getComputedStyle(e);
    return Object.keys(styles).map((name) => is.getPropertyValue(name));
  };
  const still = tryOn([e], {});
  const is = look();
  still();
  const back = tryOn([e], styles);
  const wanted = look();
  back();
  return is.join("\n") === wanted.join("\n");
}

const sheetsOf = (page: Document): Element[] => [...page.querySelectorAll("style")];

/** The HTML with a rule for a kind, and the sheet it went into, before and after; `was` is null for a new one. */
function ruled(html: string, selector: string, styles: Styles, firm: boolean): { html: string; was: string | null; is: string } {
  const page = new DOMParser().parseFromString(html, "text/html");
  const sheets = sheetsOf(page);
  const sheet = sheets.findLast((s) => ruleIn(s.textContent, selector)) ?? sheets.at(-1);
  if (!sheet) {
    const is = withRule("", selector, styles, firm);
    const all = changedPart({ page: "", html, path: [0] }, (head) => {
      head.append(Object.assign(head.ownerDocument.createElement("style"), { textContent: is }));
    });
    return { html: all, was: null, is };
  }
  const was = sheet.textContent;
  const is = withRule(was, selector, styles, firm);
  const at = html.indexOf(was);
  // Only what changes is touched. A text that is there twice is found by its place.
  if (at >= 0 && html.indexOf(was, at + 1) < 0) return { html: html.slice(0, at) + is + html.slice(at + was.length), was, is };
  sheet.textContent = is;
  return { html: `${page.doctype ? "<!doctype html>\n" : ""}${page.documentElement.outerHTML}`, was, is };
}

/**
 * The HTML of the page with other styles for a part, or for its whole `kind`. `drawn`: the page as it is seen, which changes with
 * it. What another rule of the page would overrule is said with more weight.
 */
export function restyled({ html, path }: Pick<Part, "html" | "path">, drawn: Document, kind: string | null, styles: Styles): string {
  const e = elementOf(drawn, path) as HTMLElement;
  for (const firm of [false, true]) {
    let back: () => void;
    let next: string;
    if (kind) {
      const change = ruled(html, kind, styles, firm);
      next = change.html;
      const there = change.was === null ? undefined : sheetsOf(drawn).find((s) => s.textContent === change.was);
      const sheet = there ?? drawn.head.appendChild(drawn.createElement("style"));
      sheet.textContent = change.is;
      back = () => {
        if (there) there.textContent = change.was;
        else sheet.remove();
      };
    } else {
      next = changedPart({ page: "", html, path }, (it) => put(it as HTMLElement, styles, firm));
      back = keeping(e);
      put(e, styles, firm);
    }
    if (firm || holds(e, styles)) return next;
    back();
  }
  return html;
}
