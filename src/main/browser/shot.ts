// A picture of a page, as an agent was given it: what a place in it stands for, and whether it still looks the same there.
import { type NativeImage, nativeImage } from "electron";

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

/** A part of the page's window, in its pixels. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Grey, for any page. */
const PAINT = Buffer.from([0x99, 0x99, 0x99, 0xff]);
/** A picture with parts of it painted over. `scale`: so many of its pixels are one of the page's. */
export function covered(image: NativeImage, boxes: readonly Box[], scale: number): NativeImage {
  if (!boxes.length) return image;
  const { width, height } = image.getSize();
  const pixels = image.toBitmap();
  const within = (v: number, most: number) => Math.min(most, Math.max(0, v));
  for (const b of boxes) {
    const left = within(Math.floor(b.x * scale), width);
    const right = within(Math.ceil((b.x + b.width) * scale), width);
    const bottom = within(Math.ceil((b.y + b.height) * scale), height);
    for (let y = within(Math.floor(b.y * scale), height); y < bottom; y++)
      pixels.fill(PAINT, (y * width + left) * 4, (y * width + right) * 4);
  }
  return nativeImage.createFromBitmap(pixels, { width, height });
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
