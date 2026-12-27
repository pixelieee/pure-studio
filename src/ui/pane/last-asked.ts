// Of two answers to the same question the one that was asked for last counts, whichever comes first.

/** Asks for several things at once. What it returns leaves out those that were asked for again meanwhile. */
export function lastAsked<T>(ask: (key: string) => Promise<T>): (keys: readonly string[]) => Promise<[string, T][]> {
  const turns = new Map<string, number>();
  let turn = 0;
  return async (keys) => {
    const mine = ++turn;
    for (const key of keys) turns.set(key, mine);
    const found = await Promise.all(keys.map(async (key): Promise<[string, T]> => [key, await ask(key)]));
    return found.filter(([key]) => turns.get(key) === mine);
  };
}
