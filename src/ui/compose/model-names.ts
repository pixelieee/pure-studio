// Models as people know them: a readable name for an id, and which few of many stand in the menu.
import type { Settings } from "../../shared/bridge.ts";
import type { ModelEntry } from "../../shared/protocol.ts";

/** Whose names are written in a way of their own. An id that begins with none of these stays as it is. */
const MAKERS: Record<string, string> = {
  claude: "Claude",
  deepseek: "DeepSeek",
  doubao: "Doubao",
  gemini: "Gemini",
  glm: "GLM",
  gpt: "GPT",
  grok: "Grok",
  kimi: "Kimi",
  minimax: "MiniMax",
  qwen: "Qwen",
};

/** "volcengine/deepseek-v4.1-flash" is DeepSeek V4.1 Flash, "claude-opus-5-6" is Claude Opus 5.6. */
export function readable(id: string): string {
  const own = id.slice(id.lastIndexOf("/") + 1);
  const [first = "", ...rest] = own
    .replace(/-(\d{4})-(\d\d)-(\d\d)$/, "-$1$2$3")
    .replace(/(?<=-\d{1,2})-(?=\d{1,2}(-|$))/g, ".")
    .split("-");
  const maker = MAKERS[first.toLowerCase()];
  if (!maker || !rest.length) return own;
  const words = rest.map((w) =>
    /^\d{8}$/.test(w) ? `${w.slice(0, 4)}-${w.slice(4, 6)}-${w.slice(6)}` : w.charAt(0).toUpperCase() + w.slice(1),
  );
  return `${maker}${maker === "GPT" ? "-" : " "}${words.join(" ")}`;
}

export const nameOf = (m: ModelEntry): string => m.name ?? readable(m.id);
export const keyOf = (m: { provider: string; id: string }): string => `${m.provider}/${m.id}`;

/** So many are shown without asking for more. */
const FEW = 6;
/** With fewer than this, the newest ones of the same service join them. */
const SOME = 4;
/** One day's state of a model, which nobody looks for first. */
const isDated = (id: string): boolean => /-(\d{8}|\d{4}-\d\d-\d\d|\d{4})$/.test(id);

/**
 * The models that the menu shows first: all where there are few, else those that were used, in the order of the services
 * so that a row stays where it was. `now`: the key of the one in use.
 */
export function firstOf(models: readonly ModelEntry[], now: string, used: Settings["models"]): ModelEntry[] {
  if (models.length <= FEW) return [...models];
  const near = new Set([now, ...used.map((u) => u.model)]);
  const mine = models.filter((m) => near.has(keyOf(m)));
  const service = now.slice(0, now.indexOf("/"));
  const newest = models
    .filter((m) => m.provider === service && m.created && !near.has(keyOf(m)) && !isDated(m.id))
    .sort((a, b) => b.created! - a.created!)
    .slice(0, Math.max(0, SOME - mine.length));
  return models.filter((m) => mine.includes(m) || newest.includes(m));
}
