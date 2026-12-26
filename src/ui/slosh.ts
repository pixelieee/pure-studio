// Water in a tank that is moved, as linear wave theory has it: the surface is a sum of standing waves between two
// walls, and each of them swings at a pace of its own, frequency² = gravity k tanh(k depth). Long waves run ahead of
// short ones, so the surface never takes the same shape twice. No page in here.
//
// Lengths are px of the page, times are seconds.

/** At how many places the surface is told. */
export const PLACES = 128;
const WAVES = 24;
/** Heavy enough to look like water in a tank as wide as the window: it swings there and back in about 1.5 s. */
const GRAVITY = 6800;
const DEPTH = 380;
/** The part of the tank's motion that the water feels. All of it would throw the water out of the window. */
const FEEL = 0.15;
/** How soon the longest wave dies down, per second, and what thick water adds to that: it soon smooths ripples out. */
const [DRAG, THICK] = [0.38, 2200];
/** From this steepness on waves break: they lose height, the short ones within a moment. */
const BREAKS = 0.55;
/** A jolt reaches the water over about so many seconds. All at once it would make it tremble. */
const REACH = 0.09;
/** How much of a jolt goes into middling waves that nobody can foresee. */
const SPLASH = 0.03;
/** Higher waves are drawn smaller as a whole, so that they keep their shape and come no higher than this. */
const TOP = 120;
/** How high the water stands in the middle when the walls are suddenly twice as far apart. */
const SPILL = 60;
/** The far edge of the surface follows the near one this much later. */
const LAG = 0.075;
/** Below this many px nobody sees a wave. */
const STILL = 0.25;

const waves = Array.from({ length: WAVES }, (_, i) => i + 1);

export class Slosh {
  /** Of each wave: how high it stands at the left wall, and how fast it rises there. */
  readonly #high = new Float64Array(WAVES);
  readonly #rise = new Float64Array(WAVES);
  readonly #pace = new Float64Array(WAVES);
  readonly #seen = new Float32Array(2 * PLACES);
  readonly #random: () => number;
  /** What the water has yet to feel of the tank's motion, to the right and downwards. */
  #owed: [number, number] = [0, 0];
  /** Which way this pull throws each wave. Another pull, another way. */
  readonly #whim = new Float64Array(WAVES);
  #pulled = 0;
  #width = 0;

  /** `random` gives numbers from 0 to 1. */
  constructor(random: () => number = Math.random) {
    this.#random = random;
    this.resize(1000);
  }

  /** The walls stand so far apart from now on. Where they went suddenly, the water falls to where it had no room. */
  resize(width: number, suddenly = false): void {
    const before = this.#width;
    this.#width = Math.max(100, width);
    for (const n of waves) {
      const k = (n * Math.PI) / this.#width;
      this.#pace[n - 1] = Math.sqrt(GRAVITY * k * Math.tanh(k * DEPTH));
    }
    if (suddenly) this.#rise[1]! -= this.#pace[1]! * SPILL * Math.max(-1, Math.min(1, Math.log2(this.#width / before)));
  }

  /** The tank got faster by so many px per second, to the right and downwards. The water stays behind. */
  push(right: number, down: number): void {
    this.#owed[0] += right;
    this.#owed[1] += down;
  }

  step(seconds: number): void {
    const part = 1 - Math.exp(-seconds / REACH);
    const [right, down] = [this.#owed[0] * part, this.#owed[1] * part];
    this.#owed = [this.#owed[0] - right, this.#owed[1] - down];
    // The pull is nothing when it ends or turns round, so nobody sees the waves get another way there.
    const way = Math.abs(right) < 0.5 ? 0 : Math.sign(right);
    if (way !== this.#pulled) {
      this.#pulled = way;
      for (const n of waves) this.#whim[n - 1] = n > 3 ? (this.#random() - 0.5) / n : 0;
    }
    const breaking = Math.max(0, this.#steepness() - BREAKS);
    for (const n of waves) {
      const i = n - 1;
      const pace = this.#pace[i]!;
      // Under a steady pull the surface would be a slope; this is the share of wave n in a slope.
      const share = n % 2 ? (4 * this.#width) / (GRAVITY * (Math.PI * n) ** 2) : 0;
      // Moved upwards the water weighs more, and the waves that are there swing harder. Still water stays still.
      const weight = this.#high[i]! / GRAVITY;
      const high = this.#high[i]!;
      const rise = this.#rise[i]! + pace * FEEL * (pace * (share * right + weight * down) + SPLASH * this.#whim[i]! * Math.abs(right) * 6);
      const fade = Math.exp(-seconds * (DRAG + THICK * ((n * Math.PI) / this.#width) ** 2 + breaking * n));
      const [cos, sin] = [Math.cos(pace * seconds), Math.sin(pace * seconds)];
      this.#high[i] = fade * (high * cos + (rise / pace) * sin);
      this.#rise[i] = fade * (rise * cos - high * pace * sin);
    }
  }

  #steepness(): number {
    return waves.reduce((sum, n) => sum + (Math.abs(this.#high[n - 1]!) * n * Math.PI) / this.#width, 0);
  }

  /**
   * How far the surface stands above its level, in px, at PLACES places from the left wall to the right one: at the
   * near edge and at the far edge, in turns. The next call writes over it.
   */
  surface(): Float32Array {
    const near = this.#edge(0);
    const far = this.#edge(LAG);
    const highest = Math.max(...near.map(Math.abs), ...far.map(Math.abs));
    const less = TOP / Math.hypot(TOP, highest);
    for (let i = 0; i < PLACES; i++) {
      this.#seen[2 * i] = near[i]! * less;
      this.#seen[2 * i + 1] = far[i]! * less;
    }
    return this.#seen;
  }

  /** The surface as it was `ago` seconds before. */
  #edge(ago: number): number[] {
    const was = waves.map((n) => {
      const pace = this.#pace[n - 1]!;
      return this.#high[n - 1]! * Math.cos(pace * ago) - (this.#rise[n - 1]! / pace) * Math.sin(pace * ago);
    });
    // The water also moves sideways, towards the crests: that makes them sharp and the troughs wide. More than 0.8
    // would fold the surface over.
    const side = Math.min(1, 0.8 / Math.max(0.01, this.#steepness()));
    const at: [number, number][] = [];
    for (let i = 0; i < PLACES; i++) {
      let [x, y] = [i / (PLACES - 1), 0];
      for (const n of waves) {
        const angle = (n * Math.PI * i) / (PLACES - 1);
        x -= (side * was[n - 1]! * Math.sin(angle)) / this.#width;
        y += was[n - 1]! * Math.cos(angle);
      }
      at.push([x, y]);
    }
    const heights: number[] = [];
    let j = 0;
    for (let i = 0; i < PLACES; i++) {
      const x = i / (PLACES - 1);
      while (j < PLACES - 2 && at[j + 1]![0] < x) j++;
      const [[x0, y0], [x1, y1]] = [at[j]!, at[j + 1]!];
      heights.push(y0 + (y1 - y0) * Math.min(1, Math.max(0, (x - x0) / Math.max(1e-6, x1 - x0))));
    }
    // What came together at the crests is taken off everywhere: no water is ever lost.
    const mean = heights.reduce((a, b) => a + b, 0) / PLACES;
    return heights.map((y) => y - mean);
  }

  /** Nothing is left to see. */
  get still(): boolean {
    return (
      Math.hypot(...this.#owed) < 5 &&
      waves.every((n) => Math.hypot(this.#high[n - 1]!, this.#rise[n - 1]! / this.#pace[n - 1]!) < STILL / Math.sqrt(n))
    );
  }
}
