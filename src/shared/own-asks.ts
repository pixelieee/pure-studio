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

/** Whether the app may fill in a login on this page, one of those that are saved for its site. The yes says which name. */
export interface LoginQuestion {
  kind: "login";
  page: string;
  site: string;
  names: string[];
}

export type OwnQuestion = TabQuestion | LoginQuestion | ProgramQuestion;
export type OwnAsk = { id: string } & OwnQuestion;

/** A task waits for the user's answer to this; and it does not any more. */
export type OwnAskNews = { task: string } & ({ kind: "ask"; ask: OwnAsk } | { kind: "settled"; id: string });
