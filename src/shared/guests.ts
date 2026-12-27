// Agents of other makers, for the settings and for the choice of who does a task. Pure.

/** One that this app knows how to talk to. */
export interface OtherAgent {
  id: string;
  name: string;
  /** Where its maker tells how to install it. */
  page: string;
  found: boolean;
  /** A program that it needs besides, and that is not there. */
  lacks?: { name: string; page: string };
  /** The command for its sign-in, where the user has to type it in a terminal. */
  typed?: string;
}

/** What it says of itself when it is asked, which takes a while. */
export interface Standing {
  /** "" when it did not say. */
  version: string;
  /** Null when it can't be told. */
  signedIn: boolean | null;
}

/** What keeps a guest from working and what the user can do something about. */
export const TROUBLES = {
  signIn: "not signed in",
  reopen: "can not open a conversation again",
  gone: "does not have this conversation any more",
  missing: "not found on this computer",
} as const;
export type Trouble = keyof typeof TROUBLES;

export const troubleOf = (name: string, what: Trouble): string => `${name}: ${TROUBLES[what]}`;

/** Which trouble a message tells, and of whom. Null for any other message. */
export function troubleIn(message: string): { name: string; what: Trouble } | null {
  for (const [what, words] of Object.entries(TROUBLES))
    if (message.endsWith(`: ${words}`)) return { name: message.slice(0, -words.length - 2), what: what as Trouble };
  return null;
}
