// Addresses of web pages: what somebody types, what may be opened at all, and how one is shown. The window and the main
// process ask the same questions here; the main process does not rely on the window's answer.

/** An address as `URL` reads it, if it is one of the web. Everything else, such as file: or javascript:, is none. */
function webOf(text: string): URL | null {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname) return null;
  // A name before the "@" only serves to look like another host.
  url.username = "";
  url.password = "";
  return url;
}

export const isWeb = (address: string): boolean => !!webOf(address);

const isOwn = (host: string): boolean => /^(localhost|.+\.localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1?\])$/.test(host);

/** A page of this computer, such as a server under development. */
export const isLocal = (address: string): boolean => isOwn(webOf(address)?.hostname ?? "");

/** The site that a login can be saved for, of an address as somebody types it: only one that comes protected, or this computer. */
export function loginSiteOf(typed: string): string | null {
  const url = webOf(addressOf(typed) ?? "");
  return url && (url.protocol === "https:" || isOwn(url.hostname)) ? url.origin : null;
}

/** Hosts that hardly ever have a certificate: this computer, bare numbers, and names of the local network. */
const isPlain = (host: string): boolean => isOwn(host) || /^\d+(\.\d+){3}$|^\[.+\]$|\.(local|test|internal)$/.test(host);

/**
 * The address that somebody means: "localhost:3000", ":3000" and "example.com/a" are enough. Null for what is none; words
 * are not sent to a search engine, which nobody has chosen.
 */
export function addressOf(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  const whole = /^https?:\/\//i.test(text);
  const named = /^:\d+/.test(text) ? `localhost${text}` : text;
  // "localhost:3000" looks like a scheme, and so does "javascript:1": only a port may follow the name.
  if (!whole && !/^(\[[\da-f:]+\]|[^\s:/?#@[\]]+)(:\d{1,5})?([/?#]|$)/i.test(named)) return null;
  const url = webOf(whole ? named : `http://${named}`);
  // "45871" and "1.2" would be read as the number of a computer.
  if (!whole && /^\d+(\.\d+){3}$/.test(url?.hostname ?? "") && !/^\d+(\.\d+){3}(?![\d.])/.test(named)) return null;
  if (!url || (!whole && !isPlain(url.hostname) && !url.hostname.includes("."))) return null;
  if (!whole && !isPlain(url.hostname)) url.protocol = "https:";
  // Servers say that they listen on every address; that one cannot be gone to everywhere.
  if (/^(0\.0\.0\.0|\[::\])$/.test(url.hostname)) url.hostname = "localhost";
  return url.href;
}

export type AddressFault = "space" | "scheme" | "port" | "short";

/** What is wrong with what `addressOf` takes for none. */
export function faultOf(typed: string): AddressFault {
  const text = typed.trim();
  if (/\s/.test(text)) return "space";
  if (/^(?!https?:)[a-z][a-z\d+.-]*:(?!\d+([/?#]|$))/i.test(text)) return "scheme";
  const port = /^\d+$/.test(text) ? text : /^(?:https?:\/\/)?(?:\[[^\]]*\]|[^/?#:@]*):(\d+)(?:[/?#]|$)/i.exec(text)?.[1];
  return port && Number(port) > 65_535 ? "port" : "short";
}

/** Typed where files are searched too: only what can be no file. */
export const isSurely = (typed: string): boolean =>
  /^(https?:\/\/|:\d+|localhost(:\d+)?([/?#]|$)|127\.0\.0\.1)/i.test(typed.trim()) && !!addressOf(typed);

/** Letters and numbers of any language that can be seen; everything else stays as it is written in an address. */
const LETTER = /^(?=[\p{L}\p{M}\p{N}])\P{Default_Ignorable_Code_Point}$/u;

/** `%E7%AC%94` as the letter it stands for. */
function spelled(codes: string): string {
  try {
    return Array.from(decodeURIComponent(codes), (c) => (LETTER.test(c) ? c : encodeURIComponent(c))).join("");
  } catch {
    return codes;
  }
}

/** An address for reading: in letters, without what goes without saying. That a page of the web comes unprotected does not. */
export function shortOf(address: string): string {
  const url = webOf(address);
  if (!url) return address;
  const said = url.protocol === "https:" || isPlain(url.hostname) ? url.href.slice(url.protocol.length + 2) : url.href;
  return said
    .replace(/^([^/?#]+)\/$/, "$1")
    .replace(/^(http:\/\/[^/?#]+)\/$/, "$1")
    .replace(/(%[\da-f]{2})+/gi, spelled);
}

/** The host of an address, with its port. */
export const hostOf = (address: string): string => webOf(address)?.host ?? "";
