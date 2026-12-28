// Cookies written in a file, as extensions of browsers save them: "cookies.txt" (Netscape's form) or a list in JSON. Pure.

/** A cookie of a site, wherever it was read. */
export interface SiteCookie {
  name: string;
  value: string;
  /** Without the leading dot; `wide` says that the hosts below it get the cookie too. */
  host: string;
  wide: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  /** In seconds since 1970; absent for one that ends with the browser. */
  until?: number;
  sameSite?: "no_restriction" | "lax" | "strict";
}

const HOST = /^[a-z0-9_]([a-z0-9_.-]*[a-z0-9])?$/;

/** Put together what a file or a database says; null for what no site could have set. */
export function cookieOf(from: Omit<SiteCookie, "host" | "wide"> & { domain: string }): SiteCookie | null {
  const { domain, ...rest } = from;
  const host = domain.replace(/^\./, "").toLowerCase();
  if (!HOST.test(host) || (!rest.name && !rest.value)) return null;
  return { ...rest, host, wide: domain.startsWith("."), path: rest.path.startsWith("/") ? rest.path : "/" };
}

function ofLine(line: string): SiteCookie | null {
  const own = line.startsWith("#HttpOnly_");
  if (line.startsWith("#") && !own) return null;
  const parts = (own ? line.slice(10) : line).split("\t");
  if (parts.length < 6) return null;
  const [domain = "", below, path = "/", secure, until, name = "", ...value] = parts;
  return cookieOf({
    // The second field says it; the dot is there or not, depending on who wrote the file.
    domain: `${below?.toUpperCase() === "TRUE" ? "." : ""}${domain.replace(/^\./, "")}`,
    path,
    secure: secure?.toUpperCase() === "TRUE",
    httpOnly: own,
    ...(Number(until) > 0 && { until: Number(until) }),
    name,
    value: value.join("\t"),
  });
}

function ofEntry(v: unknown): SiteCookie | null {
  if (typeof v !== "object" || v === null) return null;
  const c = v as Record<string, unknown>;
  if (typeof c.name !== "string" || typeof c.value !== "string" || typeof c.domain !== "string") return null;
  const until = c.session === true ? 0 : Number(c.expirationDate ?? c.expires ?? 0);
  const same = String(c.sameSite ?? "").toLowerCase();
  const bare = c.domain.replace(/^\./, "");
  return cookieOf({
    domain: c.hostOnly === true ? bare : c.hostOnly === false ? `.${bare}` : c.domain,
    path: typeof c.path === "string" ? c.path : "/",
    secure: c.secure === true,
    httpOnly: c.httpOnly === true,
    ...(until > 0 && { until }),
    ...((same === "lax" || same === "strict") && { sameSite: same }),
    ...((same === "none" || same === "no_restriction") && { sameSite: "no_restriction" as const }),
    name: c.name,
    value: c.value,
  });
}

/** The cookies of a file; none when it is of neither form. */
export function cookiesIn(text: string): SiteCookie[] {
  const plain = text.replace(/^\uFEFF/, "");
  if (!/^\s*[[{]/.test(plain)) return plain.split(/\r?\n/).flatMap((line) => ofLine(line) ?? []);
  try {
    const v: unknown = JSON.parse(plain);
    const list = Array.isArray(v) ? v : (v as { cookies?: unknown }).cookies;
    return Array.isArray(list) ? list.flatMap((one) => ofEntry(one) ?? []) : [];
  } catch {
    return [];
  }
}
