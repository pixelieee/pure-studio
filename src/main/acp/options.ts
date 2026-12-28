// Pure. What can be chosen in a session, as the Agent Client Protocol tells it.
import type { Choice } from "../guests/choices.ts";
import { fields, isObject, items, words } from "../guests/read.ts";

function valuesOf(options: unknown): Choice["values"] {
  return items(options).flatMap((o) => {
    if (!isObject(o)) return [];
    if (Array.isArray(o.options)) return valuesOf(o.options);
    return typeof o.value === "string" ? [{ value: o.value, name: words(o.name) || o.value }] : [];
  });
}

/** The choices in the answer to a new or loaded session, or in an update. Null where nothing is said of them. */
export function choicesIn(answer: unknown): Choice[] | null {
  const { configOptions, modes } = fields(answer);
  if (Array.isArray(configOptions))
    return configOptions.flatMap((o): Choice[] => {
      const { id, category, type, currentValue, options } = fields(o);
      if (typeof id !== "string" || typeof currentValue !== "string" || (type !== undefined && type !== "select")) return [];
      return [{ id, about: words(category) || id, now: currentValue, values: valuesOf(options) }];
    });
  if (!isObject(modes)) return null;
  const values = items(modes.availableModes).flatMap((m) => {
    const { id, name } = fields(m);
    return typeof id === "string" ? [{ value: id, name: words(name) || id }] : [];
  });
  return [{ id: "", about: "mode", now: words(modes.currentModeId), values, older: true }];
}
