// The place in a conversation that a search leads to: found again by its words, brought into view, and marked for a moment.

/** How long the words stay marked, in ms. */
const MARKED = 4000;
const NAME = "found";

const has = (text: string, words: readonly string[]) => words.every((w) => text.includes(w));

/** Where the words stand in it. Lower-case letters can be longer than the capital, so each piece of text is compared by itself. */
function rangesIn(block: Element, words: readonly string[]): Range[] {
  const found: Range[] = [];
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const text = node.nodeValue!.toLowerCase();
    if (text.length !== node.nodeValue!.length) continue;
    for (const w of words)
      for (let at = text.indexOf(w); at >= 0; at = text.indexOf(w, at + w.length)) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + w.length);
        found.push(range);
      }
  }
  return found;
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
