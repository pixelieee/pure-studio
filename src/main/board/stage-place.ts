// Where the window for an audience goes.
import type { Rectangle } from "electron";

interface Display {
  id: number;
  bounds: Rectangle;
  workArea: Rectangle;
}

/** All of another screen than the speaker's; with one screen only, a window in its middle that can be moved and shared. */
export function placeOfStage(displays: readonly Display[], own: Display): Rectangle & { whole: boolean } {
  const other = displays.find((d) => d.id !== own.id);
  if (other) return { ...other.bounds, whole: true };
  const { x, y, width, height } = own.workArea;
  const w = Math.round(Math.min(width * 0.6, (height * 0.6 * 16) / 9));
  const h = Math.round((w * 9) / 16);
  return { x: x + Math.round((width - w) / 2), y: y + Math.round((height - h) / 2), width: w, height: h, whole: false };
}
