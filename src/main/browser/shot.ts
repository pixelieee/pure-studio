// A picture of a page, as an agent was given it: what a place in it stands for, and whether it still looks the same there.
import { nativeImage } from "electron";

export interface Shot {
  /** As a JPEG in base64. */
  data: string;
  /** Its size, in its own pixels. */
  width: number;
  height: number;
  /** So many of them are one of the page's. */
  scale: number;
  /** The document, and which part of it: another one, or one that was scrolled, has another. */
  of: string;
}

/** So far around a place it has to look the same, in pixels of the picture. */
const AROUND = 32;
/** A pixel is another when a colour differs by more than this, and the place is when more than this share of them are: the
 * bar where text is written blinks. */
const OTHER = 40;
const SHARE = 0.02;

/** Whether two pictures of the same size look the same around a place. */
export function sameAround(a: Shot, b: Shot, at: { x: number; y: number }): boolean {
  if (a.of !== b.of || a.width !== b.width || a.height !== b.height) return false;
  const x = Math.max(0, Math.round(at.x) - AROUND);
  const y = Math.max(0, Math.round(at.y) - AROUND);
  const part = { x, y, width: Math.min(a.width - x, 2 * AROUND), height: Math.min(a.height - y, 2 * AROUND) };
  const [one, two] = [a, b].map(({ data }) => nativeImage.createFromBuffer(Buffer.from(data, "base64")).crop(part).toBitmap());
  if (!one?.length || one.length !== two?.length) return false;
  let other = 0;
  for (let i = 0; i < one.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(one[i + c]! - two[i + c]!) > OTHER)) other++;
  return other <= (one.length / 4) * SHARE;
}
