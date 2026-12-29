// The board moves from what is seen to something else, unless the user takes hold of it on the way.
import { between, type View } from "./view.ts";

/** How long the way takes, in ms. */
const WAY = 260;

export interface Seen {
  /** Null: nothing was seen yet. */
  view: View | null;
  setView: (v: View) => void;
  /** The user has a shape in hand, or writes; then nothing moves. */
  busy: () => boolean;
}

/** `now`: what is seen at that moment. The answer ends it where it is. */
export function glide(now: () => Seen, to: View): () => void {
  const { view, setView } = now();
  if (!view || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setView(to);
    return () => {};
  }
  const began = performance.now();
  const ours = new Set([view]);
  let next = requestAnimationFrame(function step(time) {
    // The user took hold of the board, or turned the wheel: it is theirs.
    if (now().busy() || !ours.has(now().view!)) return;
    const t = Math.min(1, Math.max(0, (time - began) / WAY));
    const v = t < 1 ? between(view, to, 1 - (1 - t) ** 3) : to;
    ours.add(v);
    now().setView(v);
    if (t < 1) next = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(next);
}
