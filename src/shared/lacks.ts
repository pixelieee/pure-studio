// What keeps something that an agent gave from being a shape of the board, told so that it can be mended: facts only.

const KINDS = ["box", "page", "text", "note", "arrow", "pen"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The fields of `names` that are no numbers. */
const numbersIn = (v: Record<string, unknown>, names: readonly string[]): string[] => names.filter((n) => typeof v[n] !== "number");

const list = (names: readonly string[]): string => names.map((n) => `"${n}"`).join(", ");

/** One sentence on a thing that `shapeFrom` has refused. */
export function lackOf(v: unknown): string {
  if (!isObject(v)) return "A shape is an object.";
  if (typeof v.id !== "string" || !/^[\w-]{1,40}$/.test(v.id)) return '"id" has to be 1 to 40 letters, digits, "-" or "_".';
  const about = (what: string) => `Shape "${v.id}": ${what}`;
  if (v.kind === undefined) return about(`"kind" is missing. It is one of ${list(KINDS)}.`);
  if (!KINDS.includes(v.kind as string)) return about(`"kind" is ${JSON.stringify(v.kind)}. It has to be one of ${list(KINDS)}.`);
  if (v.kind === "arrow") {
    const ends = ["from", "to"].filter((n) => v[n] === undefined);
    return about(ends.length ? `${list(ends)} missing.` : '"from" and "to" have to be ids of shapes, or {x, y}.');
  }
  if (v.kind === "pen") return about('"points" has to be a list of two or more {x, y}.');
  const missing = numbersIn(v, v.kind === "box" || v.kind === "page" ? ["x", "y", "w", "h"] : ["x", "y"]);
  if (missing.length) return about(`${list(missing)} missing or no number.`);
  if (v.kind === "page" && (typeof v.html !== "string" || !v.html.trim())) return about('"html" is missing or empty.');
  return about("a number is too large.");
}
