// Finds the text of a page, as it is laid out, so that it can be text in another program too. What can't be told as plain text stays in
// the picture of the page: text on a path or in a drawing, turned or upright text, text that a gradient shows through.

export interface Run {
  text: string;
  /** In px of the page. */
  size: number;
  /** As "1c1b19". */
  colour: string;
  /** From 0 to 1. */
  clear: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  /** More room between letters than usual, in px. */
  spacing: number;
  /** "" for the one of the system. */
  face: string;
  /** Another line begins after it. */
  ends: boolean;
}
/** What is written in one element and those within its lines. */
export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  align: "left" | "center" | "right" | "justify";
  /** From one line to the next, in px. */
  leading: number;
  lines: number;
  runs: Run[];
}

const INLINE = /^(inline|contents|ruby)/;
const NONE = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|TEXTAREA|SELECT|INPUT|IFRAME|CANVAS|SVG|MATH|OBJECT)$/i;
const SYSTEM = /^(system-ui|ui-[\w-]+|sans-serif|serif|monospace|cursive|fantasy|emoji|math|-apple-system|BlinkMacSystemFont)$/i;

/** Whether this computer has the font: then these letters are as wide with two others to fall back on. */
function isHere(face: string, on: CanvasRenderingContext2D): boolean {
  const wide = (font: string) => {
    on.font = `64px ${font}`;
    return on.measureText("mmWWli10&@").width;
  };
  const quoted = JSON.stringify(face);
  return wide(`${quoted}, monospace`) !== wide("monospace") || wide(`${quoted}, serif`) !== wide("serif");
}

/** The first one of them that the page is drawn with; "" for that of the system. */
function faceOf(families: string, on: CanvasRenderingContext2D): string {
  for (const f of families.split(",")) {
    const face = f.trim().replace(/^["']|["']$/g, "");
    if (SYSTEM.test(face)) return "";
    if (isHere(face, on)) return face;
  }
  return "";
}

/** Any colour that a style can hold, as it is drawn. */
function colourOf(value: string, on: CanvasRenderingContext2D): { hex: string; clear: number } {
  on.clearRect(0, 0, 1, 1);
  on.fillStyle = "#000";
  on.fillStyle = value;
  on.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = on.getImageData(0, 0, 1, 1).data as unknown as [number, number, number, number];
  return { hex: [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join(""), clear: 1 - a / 255 };
}

/** Whether text in it is plain: seen, upright and of one colour. */
function isPlain(e: Element, its: (e: Element) => CSSStyleDeclaration): boolean {
  for (let at: Element | null = e; at; at = at.parentElement) {
    if (NONE.test(at.tagName)) return false;
    const s = its(at);
    if (s.transform !== "none" || s.rotate !== "none" || s.scale !== "none" || s.writingMode !== "horizontal-tb") return false;
    if (Number(s.opacity) < 1 || s.filter !== "none" || s.mixBlendMode !== "normal" || s.clipPath !== "none") return false;
  }
  const s = its(e);
  return s.visibility === "visible" && s.backgroundClip !== "text" && s.webkitTextStrokeWidth === "0px" && !!s.color;
}

/** Whether all of it is inside what cuts off its content there. What is cut stays in the picture, where it is cut as well. */
function isWhole(
  block: Element,
  r: { x: number; y: number; right: number; foot: number },
  its: (e: Element) => CSSStyleDeclaration,
): boolean {
  for (let at: Element | null = block; at && at !== at.ownerDocument.body; at = at.parentElement) {
    if (its(at).overflow === "visible") continue;
    const edge = at.getBoundingClientRect();
    if (r.x < edge.left - 1 || r.y < edge.top - 1 || r.right > edge.right + 1 || r.foot > edge.bottom + 1) return false;
  }
  return true;
}

const shown = (text: string, s: CSSStyleDeclaration): string => {
  const is = s.textTransform;
  const said = is === "uppercase" ? text.toUpperCase() : is === "lowercase" ? text.toLowerCase() : text;
  return s.whiteSpace.startsWith("pre") ? said : said.replace(/[ \t\r\n\f]+/g, " ");
};

/**
 * The blocks of text of a page that is drawn in `page`, of `w` × `h` px. Afterwards these texts are not seen in it any more, so a picture of
 * it is all that lies behind them.
 */
export function takeTexts(page: Document, w: number, h: number): Block[] {
  const view = page.defaultView!;
  const its = (e: Element) => view.getComputedStyle(e);
  const on = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const held = new Map<Element, Text[]>();
  const walk = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode as Text;
    if (!text.data.trim() || !text.parentElement || !isPlain(text.parentElement, its)) continue;
    let block = text.parentElement;
    while (INLINE.test(its(block).display) && block.parentElement) block = block.parentElement;
    held.set(block, [...(held.get(block) ?? []), text]);
  }
  const blocks: Block[] = [];
  const taken: Text[] = [];
  for (const [block, texts] of held) {
    const runs: Run[] = [];
    const rects: DOMRect[] = [];
    let apart = false;
    for (const [i, text] of texts.entries()) {
      const range = page.createRange();
      range.selectNodeContents(text);
      const own = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!own.length) continue;
      const s = its(text.parentElement!);
      // Room between two texts in a line that is no space: a margin becomes one, and anything wider may hold a picture.
      const before = rects.at(-1);
      const size = Number.parseFloat(s.fontSize);
      const gap = before && own[0]!.top < before.bottom && own[0]!.bottom > before.top ? own[0]!.left - before.right : 0;
      if (gap > size) apart = true;
      else if (gap > size * 0.12 && !/\s$/.test(runs.at(-1)!.text) && !/^\s/.test(text.data)) runs.at(-1)!.text += " ";
      const { hex, clear } = colourOf(s.webkitTextFillColor || s.color, on);
      const after = texts[i + 1];
      let ends = false;
      if (after) {
        const between = page.createRange();
        between.setStartAfter(text);
        between.setEndBefore(after);
        ends = !!between.cloneContents().querySelector("br");
      }
      const said = shown(text.data, s);
      runs.push({
        ...{ text: runs.length && !runs.at(-1)!.ends ? said : said.trimStart(), size, colour: hex, clear },
        ...{ bold: Number(s.fontWeight) >= 600, italic: s.fontStyle !== "normal", underline: s.textDecorationLine.includes("underline") },
        ...{ face: faceOf(s.fontFamily, on), spacing: Number.parseFloat(s.letterSpacing) || 0, ends },
      });
      rects.push(...own);
    }
    if (!rects.length) continue;
    const [x, y] = [Math.min(...rects.map((r) => r.left)), Math.min(...rects.map((r) => r.top))];
    const [right, foot] = [Math.max(...rects.map((r) => r.right)), Math.max(...rects.map((r) => r.bottom))];
    // What lies outside is not seen in the page either.
    if (x >= w || y >= h || right <= 0 || foot <= 0) continue;
    // A mark or a picture before the first word, which is not among the texts, would lie under it.
    const indented = rects[0]!.left > x + 2 && rects.some((r) => r.top >= rects[0]!.bottom - 1 && r.left < rects[0]!.left - 2);
    if (apart || (indented && /^(left|start|justify)$/.test(its(block).textAlign)) || !isWhole(block, { x, y, right, foot }, its)) continue;
    const last = runs.at(-1)!;
    last.text = last.text.trimEnd();
    const s = its(block);
    const size = Math.max(...runs.map((r) => r.size));
    const lines = new Set(rects.map((r) => Math.round((r.top + r.bottom) / 2 / (size * 0.6)))).size;
    const align = s.textAlign === "end" ? "right" : s.textAlign === "start" ? "left" : s.textAlign.replace("-webkit-", "");
    blocks.push({
      ...{ x, y, w: right - x, h: foot - y, lines, runs },
      align: align === "center" || align === "right" || align === "justify" ? align : "left",
      leading: Number.parseFloat(s.lineHeight) || size * 1.2,
    });
    taken.push(...texts);
  }
  for (const text of taken) {
    const span = page.createElement("span");
    span.style.cssText =
      "-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important";
    text.replaceWith(span);
    span.append(text);
  }
  return blocks;
}
