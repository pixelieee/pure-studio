// Lets only so many of something run at once; the others wait, first come, first served.

/** Runs what it is given when one of `places` is free. */
export function turns(places: number): <R>(f: () => Promise<R>) => Promise<R> {
  let free = places;
  const waiting: (() => void)[] = [];
  return async (f) => {
    if (free > 0) free--;
    else await new Promise<void>((go) => waiting.push(go));
    try {
      return await f();
    } finally {
      // The place goes to the next one without being free in between.
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
}
