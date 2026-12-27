// What the app itself asks the user before an agent goes on. It does not leave that to pure, which asks nothing in some
// modes, and which a program that an agent starts could pass by.

import type { ProgramQuestion } from "./computer.ts";

/** Whether the agent may act in this tab of the user's. `page` names it, as in `PageNews`. */
export interface TabQuestion {
  kind: "tab";
  page: string;
  title: string;
  url: string;
}

/** A part of a login that a page has a field for: a code is one that is good once. */
export type LoginPart = "name" | "password" | "code";

/**
 * What the app may fill in on this page to sign in: a login that is saved for its site, one of these names, or what the
 * user types now. The yes says which name, or `typeLogin` brings what was typed.
 */
export interface LoginQuestion {
  kind: "login";
  page: string;
  site: string;
  names: string[];
  wants: LoginPart[];
  /** Whom the password is for, when the page had asked for the name before. */
  as?: string;
  /** Whether what is typed can be saved. */
  keeps: boolean;
}

/** What the user typed, by the parts that were wanted. */
export type TypedLogin = Partial<Record<LoginPart, string>> & { keep: boolean };

export type OwnQuestion = TabQuestion | LoginQuestion | ProgramQuestion;
export type OwnAsk = { id: string } & OwnQuestion;

/** A task waits for the user's answer to this; and it does not any more. */
export type OwnAskNews = { task: string } & ({ kind: "ask"; ask: OwnAsk } | { kind: "settled"; id: string });
