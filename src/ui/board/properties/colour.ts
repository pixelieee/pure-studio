// Colours as a page has them and as a person writes them.

/** Parts of a page that are asked for their colours, and colours that are offered. */
const MOST = { parts: 3000, colours: 14 };

let pen: CanvasRenderingContext2D | null | undefined;

/** `#rrggbb`, with two more digits where it lets something through; "" for none at all. Any way to write a colour will do. */
export function hexOf(colour: string): string {
  const said = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(colour);
  let [r, g, b, a] = [0, 0, 0, 0];
  if (said) [r, g, b, a] = [Number(said[1]), Number(said[2]), Number(said[3]), Math.round(Number(said[4] ?? 1) * 255)];
  else {
    pen ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!pen || !CSS.supports("color", colour)) return "";
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data as unknown as [number, number, number, number];
  }
  const two = (n: number) => n.toString(16).padStart(2, "0");
  return a ? `#${two(r)}${two(g)}${two(b)}${a < 255 ? two(a) : ""}` : "";
}

/** What was typed as a colour: a name, `#abc`, or the digits alone; "" for what is none. */
export function typedColour(text: string): string {
  const said = text.trim();
  const all = /^[\da-f]{3,8}$/i.test(said) ? `#${said}` : said;
  return all && CSS.supports("color", all) ? hexOf(getComputedColour(all)) : "";
}

const getComputedColour = (colour: string): string => {
  const e = Object.assign(document.createElement("i"), { hidden: true });
  e.style.color = colour;
  document.body.append(e);
  const is = getComputedStyle(e).color;
  e.remove();
  return is;
};

/** Whether words of its own stand in it, not only in what it holds. */
export const speaks = (e: Element): boolean => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && !!n.nodeValue?.trim());

/** The colours that a page uses, the most frequent first: what is chosen from them fits in. */
export function coloursOf(page: Document): string[] {
  const times = new Map<string, number>();
  const count = (colour: string) => {
    const hex = hexOf(colour);
    if (hex) times.set(hex, (times.get(hex) ?? 0) + 1);
  };
  for (const e of [...page.body.querySelectorAll("*"), page.body].slice(0, MOST.parts)) {
    const is = page.defaultView!.getComputedStyle(e);
    count(is.backgroundColor);
    if (speaks(e)) count(is.color);
    if (is.borderTopStyle !== "none" && is.borderTopWidth !== "0px") count(is.borderTopColor);
  }
  return [...times]
    .sort(([, a], [, b]) => b - a)
    .slice(0, MOST.colours)
    .map(([hex]) => hex);
}
