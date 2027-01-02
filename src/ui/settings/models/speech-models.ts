// Which of the services that are set up can write down what is said, and with which model. Pure.
import type { ModelEntry, ProviderEntry } from "../../../shared/protocol.ts";

/** The model that a service recommends for recordings; it names none among those that write. */
const USUAL: Record<string, string> = { openai: "gpt-transcribe" };
/** The usual names of models that write down what is said. */
const HEARS = /whisper|transcri|sensevoice|paraformer|(^|[^a-z])(asr|stt)([^a-z]|$)/i;
/** The speech model of each service that has one. A service that lists none is not offered: a recording would only fail. */
export function hearing(known: readonly ProviderEntry[], models: readonly ModelEntry[]): ReadonlyMap<string, string> {
  const all = known
    .filter((p) => p.configured)
    .map(({ name }) => {
      const model = USUAL[name] ?? models.find((m) => m.provider === name && HEARS.test(m.id))?.id;
      return [name, model] as const;
    });
  return new Map(all.filter((one): one is readonly [string, string] => !!one[1]));
}
