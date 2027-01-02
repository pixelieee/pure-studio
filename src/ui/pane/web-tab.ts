// A new tab with a web page.
import type { Tab } from "./tabs.ts";

let pages = 0;

/** A tab for an address, or one that waits for it. What it shows is asked for when it comes into view. */
export const webTab = (url = "", id = `web ${++pages}`): Extract<Tab, { kind: "web" }> => ({
  kind: "web",
  id,
  now: { url, title: "", loading: false, back: false, forward: false },
});
