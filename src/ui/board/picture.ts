// The board as a picture for a message: the drawing itself, with the colours that the window gives it.
import { type Board, roomOfAll } from "../../shared/board.ts";
import { measure } from "./shapes.tsx";

const LOOKS = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "font-weight"];
/** Around the drawing, and the longest side of the picture, in px. */
const EDGE = 24;
const LARGE = 1600;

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
  const [w, h] = [room.w + 2 * EDGE, room.h + 2 * EDGE];
  const ground = getComputedStyle(drawing.closest(".board")!).backgroundColor;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${room.x - EDGE} ${room.y - EDGE} ${w} ${h}">${new XMLSerializer().serializeToString(copy)}</svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const scale = Math.min(2, LARGE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(w * scale), Math.ceil(h * scale)];
  const on = canvas.getContext("2d")!;
  on.fillStyle = ground;
  on.fillRect(0, 0, canvas.width, canvas.height);
  on.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return png && new File([png], "board.png", { type: "image/png" });
}
