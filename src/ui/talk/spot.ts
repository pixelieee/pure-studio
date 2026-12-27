// Words in a conversation: the place that a search leads to, brought into view and marked for a moment, and all places
// where a text stands.

/** How long the words stay marked, in ms. */
const MARKED = 4000;
const NAME = "found";

const has = (text: string, words: readonly string[]) => words.every((w) => text.includes(w));

/** What each paragraph, line of a list or cell of a table is. Words do not go on from one into the next. */
const PARTS = "p, li, td, th, pre, h1, h2, h3, h4, h5, h6, .mine, .prose, .step";

/** Where the words stand in it, also those of which a part is bold or a link. */
function rangesIn(block: Element, words: readonly string[]): Range[] {
  const found: Range[] = [];
  let part: Element | null = null;
  let nodes: { node: Node; from: number }[] = [];
  let text = "";
  const search = () => {
    const spot = (at: number, end: boolean): [Node, number] => {
      const { node, from } = nodes.findLast((n) => (end ? n.from < at : n.from <= at))!;
      return [node, at - from];
    };
    for (const w of words)
      for (let at = text.indexOf(w); at >= 0; at = text.indexOf(w, at + w.length)) {
        const range = document.createRange();
        range.setStart(...spot(at, false));
        range.setEnd(...spot(at + w.length, true));
        found.push(range);
      }
  };
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const own = node.parentElement!.closest(PARTS);
    if (own !== part) {
      search();
      [part, nodes, text] = [own, [], ""];
    }
    // The parts of a line stand apart, which only its style says.
    if (text && own?.matches(".step")) text += " ";
    nodes.push({ node, from: text.length });
    // A lower-case letter can be longer than its capital: then the places would be wrong, so such a piece stays as it is.
    const low = node.nodeValue!.toLowerCase();
    text += low.length === node.nodeValue!.length ? low : node.nodeValue!;
  }
  search();
  return found;
}

/** What is looked through: what was said, thought and done, and the text of a file. */
const SEARCHED = [
  ".mine",
  ".prose",
  ".step",
  ".now .mono",
  ".output pre:not(.typed), .output .long",
  ".change tr:not(.gap) > td:last-child",
  ".source > pre:last-child",
].join();
/** What is on its way out, and steps that are there a second time. */
const NOT = ".leaving, .sofar";

/** Every place where the text (in lower case) stands in a conversation or a file, from the top. */
export const placesOf = (box: Element, text: string): Range[] =>
  [...box.querySelectorAll(SEARCHED)].flatMap((said) => (said.closest(NOT) ? [] : rangesIn(said, [text])));

/** Mark all places, and the one that is shown more than the others. */
export function markHere(all: readonly Range[], here: Range): void {
  CSS.highlights.set(NAME, new Highlight(...all));
  const one = new Highlight(here);
  one.priority = 1;
  CSS.highlights.set("here", one);
}
export function unmark(): void {
  for (const name of [NAME, "here"]) CSS.highlights.delete(name);
}

/** Scroll something so that a place in it shows. `outer`: the box of the search lies over its upper edge. */
function fit(e: Element, place: Range, outer: boolean): void {
  const [at, view] = [place.getBoundingClientRect(), e.getBoundingClientRect()];
  if (at.top < view.top + (outer ? 60 : 0) || at.bottom > view.bottom - (outer ? 40 : 0))
    e.scrollTop += at.top - view.top - view.height / 2;
  if (at.left < view.left || at.right > view.right) e.scrollLeft += at.left - view.left - view.width / 2;
}

/** Bring a place into view, if it is not there. */
export function bring(box: HTMLElement, place: Range): void {
  const own = place.startContainer.parentElement!;
  const go = () => {
    if (!place.getBoundingClientRect().height) return own.scrollIntoView({ block: "center" });
    // A long output scrolls inside of what is said.
    const scrolls: Element[] = [];
    for (let e = own; e !== box.parentElement; e = e.parentElement!) if (/auto|scroll/.test(getComputedStyle(e).overflow)) scrolls.push(e);
    for (const e of scrolls) fit(e, place, e === scrolls.at(-1));
  };
  go();
  // What came into view has its real height only now.
  requestAnimationFrame(go);
}

/** Lead to the newest message that has all the words (in lower case). False when there is none. */
export function leadTo(column: Element, words: readonly string[]): boolean {
  const block = [...column.querySelectorAll(".mine, .prose")].findLast((b) => has(b.textContent.toLowerCase(), words));
  if (!block) return false;
  const ranges = rangesIn(block, words);
  // In a long message, the paragraph that has all of them, if there is one.
  const near = ranges.map((r) => r.startContainer.parentElement!.closest("p, li, tr, pre, h1, h2, h3, h4") ?? block);
  const place = near.find((p) => has(p.textContent.toLowerCase(), words)) ?? near[0] ?? block;
  place.scrollIntoView({ block: "center" });
  // What came into view has its real height only now.
  requestAnimationFrame(() => place.scrollIntoView({ block: "center" }));
  const marks = new Highlight(...ranges);
  CSS.highlights.set(NAME, marks);
  setTimeout(() => {
    if (CSS.highlights.get(NAME) === marks) CSS.highlights.delete(NAME);
  }, MARKED);
  return true;
}
