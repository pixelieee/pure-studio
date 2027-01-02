// The board as a picture for a message: the drawing itself, with the colours that the window gives it.
import { type Board, type Box, roomOfAll, type Shape } from "../../shared/board.ts";
import { firstLook } from "./first-look.ts";
import { laidOut } from "./laid-out.ts";
import { measure, PAGE } from "./shapes.tsx";

const LOOKS = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "font-weight"];
/** The name of a page: its size, for a page of 1280, and how far above the page it stands. */
const NAME = { size: 28, above: 14 };
/** Around the drawing, and the longest side of the picture, in px. */
const EDGE = 24;
const LARGE = 1600;

const loaded = async (svg: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
};

const canvasOf = (w: number, h: number): CanvasRenderingContext2D => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(w), Math.ceil(h)];
  return canvas.getContext("2d")!;
};

/** What a browser gives the outermost element of a page, said here as it is not outermost in a picture. */
const GROUND = ":where(html){display:flow-root;min-height:100vh;background:#fff;color:#000}";
const GROUNDS = ["color", "image", "size", "position", "repeat", "origin", "clip"].map((n) => `background-${n}`);

/** The ground of `body` is that of the whole page, where `html` has none: a browser paints it there, also around `body`. */
function groundOf(drawn: Document): string {
  const [html, body] = [drawn.documentElement, drawn.body].map((e) => drawn.defaultView!.getComputedStyle(e)) as [
    CSSStyleDeclaration,
    CSSStyleDeclaration,
  ];
  const none = (s: CSSStyleDeclaration) => s.backgroundImage === "none" && s.backgroundColor === "rgba(0, 0, 0, 0)";
  if (!none(html) || none(body)) return "";
  const is = GROUNDS.map((n) => `${n}:${body.getPropertyValue(n)}!important`).join(";");
  return `html{${is}}body{background:none!important}`;
}

/** A page by itself as an SVG of its own: its styles reach nothing else, and `vh` is its own height. */
export async function sheetOf(shape: Extract<Shape, { kind: "page" }>): Promise<string> {
  const { w, h } = shape;
  const look = await firstLook(shape);
  const page = new DOMParser().parseFromString(look, "text/html");
  for (const e of page.querySelectorAll("script, link, meta, base")) e.remove();
  for (const s of page.querySelectorAll("style")) s.textContent = s.textContent.replace(/:root\b/g, "html");
  const ground = page.createElement("style");
  ground.textContent = GROUND;
  page.head.prepend(ground);
  page.head.append(Object.assign(page.createElement("style"), { textContent: await laidOut(look, w, h, groundOf) }));
  const inner = new XMLSerializer().serializeToString(page.documentElement);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><foreignObject width="100%" height="100%">${inner}</foreignObject></svg>`;
}

/** The same as a picture in px. */
export async function pageImage(shape: Extract<Shape, { kind: "page" }>, scale = 1): Promise<string> {
  const { w, h } = shape;
  const image = await loaded(await sheetOf(shape));
  const on = canvasOf(w * scale, h * scale);
  on.drawImage(image, 0, 0, w * scale, h * scale);
  return on.canvas.toDataURL("image/png");
}

/** A part of a page as a picture, with a little of what is around it. */
export async function pieceOf(page: Extract<Shape, { kind: "page" }>, part: Box): Promise<string> {
  const whole = new Image();
  whole.src = await pageImage(page, 2);
  await whole.decode();
  const [l, t] = [Math.max(0, part.x - 8), Math.max(0, part.y - 8)];
  const [w, h] = [Math.min(page.w, part.x + part.w + 8) - l, Math.min(page.h, part.y + part.h + 8) - t];
  if (w < 1 || h < 1) return "";
  const on = canvasOf(w * 2, h * 2);
  on.drawImage(whole, -l * 2, -t * 2);
  return on.canvas.toDataURL("image/png");
}

/** `drawing`: the group with the shapes, as it is in the window. Null for an empty board. */
export async function pictureOf(board: Board, drawing: SVGGElement): Promise<File | null> {
  const room = roomOfAll(board, measure);
  if (!room) return null;
  const copy = drawing.cloneNode(true) as SVGGElement;
  const [from, to] = [drawing, copy].map((g) => [...g.querySelectorAll<SVGElement>("*")]) as [SVGElement[], SVGElement[]];
  from.forEach((e, i) => {
    const is = getComputedStyle(e);
    for (const name of LOOKS) to[i]!.style.setProperty(name, is.getPropertyValue(name));
  });
  copy.removeAttribute("transform");
  // A frame can not be copied: in its place goes a picture of it. One that can not be drawn stays blank under its name.
  const pages = board.filter((s) => s.kind === "page");
  const frames = [...copy.querySelectorAll("foreignObject")];
  await Promise.all(
    frames.map(async (frame) => {
      const page = pages.find((s) => s.id === frame.id.slice(PAGE.length));
      const href = page && (await pageImage(page).catch(() => ""));
      if (!href) return frame.remove();
      const image = document.createElementNS("http://www.w3.org/2000/svg", "image");
      for (const name of ["x", "y", "width", "height"]) image.setAttribute(name, frame.getAttribute(name)!);
      image.setAttribute("href", href);
      frame.replaceWith(image);
    }),
  );
  // The names stand over the drawing, not in it.
  const { color, fontFamily } = getComputedStyle(drawing.closest(".board")!);
  for (const s of pages) {
    const name = document.createElementNS("http://www.w3.org/2000/svg", "text");
    name.textContent = s.text;
    for (const [is, v] of Object.entries({ x: s.x, y: s.y - NAME.above, fill: color, "font-family": fontFamily, "font-size": NAME.size }))
      name.setAttribute(is, String(v));
    copy.append(name);
  }
  if (pages.length) [room.y, room.h] = [room.y - NAME.size - NAME.above, room.h + NAME.size + NAME.above];
  const [w, h] = [room.w + 2 * EDGE, room.h + 2 * EDGE];
  const ground = getComputedStyle(drawing.closest(".board")!).backgroundColor;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${room.x - EDGE} ${room.y - EDGE} ${w} ${h}">${new XMLSerializer().serializeToString(copy)}</svg>`;
  const image = await loaded(svg);
  const scale = Math.min(2, LARGE / Math.max(w, h));
  const on = canvasOf(w * scale, h * scale);
  const { canvas } = on;
  on.fillStyle = ground;
  on.fillRect(0, 0, canvas.width, canvas.height);
  on.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return png && new File([png], "board.png", { type: "image/png" });
}
