// Whether the user may be in the middle of a text in a page that has their keyboard, though they press no key just now.
import type { WebContents } from "electron";

/** Away from the page's own scripts, and from those of an agent's hand. */
const WORLD = 1207;
/** Nothing is written on the page itself, a link or a button. All else might be a field, as a frame or an element of the page's own. */
const WRITES = "!/^(body|html|a|button)$/i.test(document.activeElement?.tagName ?? 'body')";
/** How long the page may take to say so, in ms. */
const ANSWER = 1000;

export async function isWriting(contents: WebContents): Promise<boolean> {
  if (!contents.isFocused()) return false;
  const says = contents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: WRITES }]).catch(() => true);
  // One that does not say so may have half a text in it.
  const late = new Promise<boolean>((resolve) => setTimeout(resolve, ANSWER, true));
  return !!(await Promise.race([says, late]));
}
