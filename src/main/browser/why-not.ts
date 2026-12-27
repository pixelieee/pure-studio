// Why something was not done in a page, in words for the model: they say what it can do instead.

export const NOT_NOW = "The page is gone or has changed. Read it again.";
/** A field that only the user fills in. */
export const SECRET =
  "This is for a password or a code, which you may not type. browser_login fills in a password that is saved for this site; else only the user may do it. Stop here: tell them in the conversation what to do in this tab, and to say when it is done. It stays open for them.";
/** Of a login that was to be filled in. */
export const NONE_SAVED =
  "No login is saved for this site. Only the user can sign in: tell them in the conversation what to do in this tab, and to say when it is done. It stays open for them.";
export const REFUSED = "The user refused to have it filled in. Ask them in the conversation how to go on.";
export const FILE = "Only the user can choose a file: tell them in the conversation to do that in this tab, and to say when it is done.";
/** Doing it again could order a thing twice. */
export const UNKNOWN = "The page does not answer. It is not known whether that was done: read the page before you do it again.";
/** The refs of before are not to be trusted then. */
export const STIRRED = "The user has clicked or typed in this page, or scrolled it, since you read it. Read it again before you go on.";
/** What an agent may not do in a tab of the user, and what it can do. */
export const theirs = (url: string): string =>
  `This tab is the user's, and they did not allow you to act in it. You may read it and take a picture. To do more, open ${url} in a tab of your own with browser_open, or ask them in the conversation.`;
export const IN_HAND =
  "The user is using this tab now, so nothing was done. Open the address in a tab of your own, or tell them in the conversation what you wait for.";
/** A yes is for the picture that was shown with the question. */
export const OTHER_PICTURE = "The user said yes to a place in another picture than the last one of this page. Take a new screenshot.";
