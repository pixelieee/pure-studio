// The model services that are offered by name, and where each of them hands out its keys.

export interface Service {
  id: string;
  name: string;
  /** The page of the service on which a key is made. */
  keys: string;
  /** Only for a service that pure does not know by itself. */
  api?: string;
  baseURL?: string;
}

export const SERVICES: readonly Service[] = [
  { id: "openai", name: "OpenAI", keys: "https://platform.openai.com/api-keys" },
  { id: "anthropic", name: "Anthropic", keys: "https://platform.claude.com/settings/keys" },
  {
    id: "gemini",
    name: "Gemini",
    keys: "https://aistudio.google.com/apikey",
    api: "chat",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    keys: "https://platform.deepseek.com/api_keys",
    api: "chat",
    baseURL: "https://api.deepseek.com",
  },
];

/** How a service of the user's own may be spoken to. */
export const APIS = { chat: "OpenAI Chat", responses: "Responses", anthropic: "Anthropic" } as const;
