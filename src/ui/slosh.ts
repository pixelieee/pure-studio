// Water in a tank that is moved: the shallow-water equations along one line, between two walls. No page in here.
//
//   du/dt = -g dh/dx - a - drag     what flows, pushed by the slope of the surface and by the tank's own acceleration
//   dh/dt = -depth du/dx            what rises, where more flows in than out; so no water is ever lost
//
// Lengths are px of the page, times are seconds.

export const CELLS = 96;
/** How fast a wave runs, and how deep the tank is. Together they are the gravity: speed² / depth. */
const SPEED = 900;
const DEPTH = 380;
/** Per second: how soon the water calms down, and (px² per second) how much sooner the short waves do. */
const DRAG = 0.9;
const THICKNESS = 1800;
/** The part of the tank's motion that the water feels. All of it would throw the water out of the window. */
const FEEL = 0.06;
/** The highest wave, in px; higher ones are pressed below it. */
const TOP = 34;
/** Below this many px nobody sees a wave. */
const STILL = 0.25;

export class Slosh {
  /** How far the surface stands above its level in each cell, and what flows between the cells; none through the walls. */
  readonly #high = new Float64Array(CELLS);
  readonly #flow = new Float64Array(CELLS + 1);
  readonly #seen = new Float32Array(CELLS);
  #width = 1000;

  resize(width: number): void {
    this.#width = Math.max(100, width);
  }

  /** The tank got faster by so many px per second, to the right. The water stays behind. */
  push(faster: number): void {
    for (let i = 1; i < CELLS; i++) this.#flow[i]! -= faster * FEEL;
  }

  step(seconds: number): void {
    const [high, flow] = [this.#high, this.#flow];
    const cell = this.#width / CELLS;
    // A wave must not cross a cell in one step.
    const steps = Math.ceil((seconds * SPEED) / (cell * 0.5));
    const dt = seconds / steps;
    const pull = (dt * SPEED * SPEED) / DEPTH / cell;
    const spread = (dt * THICKNESS) / (cell * cell);
    for (let n = 0; n < steps; n++) {
      let left = 0;
      for (let i = 1; i < CELLS; i++) {
        const now = flow[i]!;
        flow[i] = now * (1 - DRAG * dt) - pull * (high[i]! - high[i - 1]!) + spread * (left - 2 * now + flow[i + 1]!);
        left = now;
      }
      for (let i = 0; i < CELLS; i++) high[i]! -= ((dt * DEPTH) / cell) * (flow[i + 1]! - flow[i]!);
    }
  }

  /** How far the surface stands above its level in each cell, in px, from the left. The next call writes over it. */
  surface(): Float32Array {
    for (let i = 0; i < CELLS; i++) this.#seen[i] = TOP * Math.tanh(this.#high[i]! / TOP);
    return this.#seen;
  }

  /** Nothing is left to see. */
  get still(): boolean {
    const slow = (STILL * SPEED) / DEPTH;
    return this.#high.every((h) => Math.abs(h) < STILL) && this.#flow.every((u) => Math.abs(u) < slow);
  }
}
