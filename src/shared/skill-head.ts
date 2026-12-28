// The head of a SKILL.md: its name and what it is for. Only as much of YAML as such heads use. Pure.

const plain = (s: string): string => {
  const v = s.trim();
  if (/^".*"$/s.test(v))
    try {
      return String(JSON.parse(v));
    } catch {
      return v.slice(1, -1);
    }
  return /^'.*'$/s.test(v) ? v.slice(1, -1).replaceAll("''", "'") : v;
};

/** "" for what it does not say. */
export function headOf(text: string): { name: string; description: string } {
  const head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const of = (key: string): string => {
    const lines = head.split(/\r?\n/);
    const at = lines.findIndex((l) => l.startsWith(`${key}:`));
    if (at < 0) return "";
    const first = lines[at]!.slice(key.length + 1).trim();
    const end = lines.findIndex((l, i) => i > at && /^\S/.test(l));
    const more = lines.slice(at + 1, end < 0 ? undefined : end).map((l) => l.trim());
    // A block (`>` or `|`), or words that go on in the lines below.
    return (/^[>|][+-]?$/.test(first) ? more.join(" ") : plain([first, ...more].join(" "))).replace(/\s+/g, " ").trim();
  };
  return { name: of("name"), description: of("description") };
}

/** The text without its head. */
export const bodyOf = (text: string): string => text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
