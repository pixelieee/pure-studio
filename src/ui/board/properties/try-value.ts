// Another value of a tweak, shown where its page is drawn: in the document of one at rest, and in one that runs, which goes on.
import { placesOf, type Tweak, withValue } from "../../../shared/tweaks.ts";
import { redrawn } from "../drawn.ts";
import { framesOf } from "../shapes.tsx";

/** What is between the tags of a style sheet, so that it can be looked at as a part of a page. */
const TAGS = ["<style>", "</style>"] as const;

/** In the style sheet itself, as it stands in the page too: the document can be written down as it is then. */
function put(page: Document, tweak: Tweak, value: string, where: string): void {
  if (!tweak.sets.startsWith("--")) page.documentElement.setAttribute(tweak.sets, value);
  else
    for (const sheet of [...page.querySelectorAll("style")].reverse()) {
      const is = TAGS.join(sheet.textContent);
      if (!placesOf(is, tweak).some((p) => p.where === where)) continue;
      sheet.textContent = withValue(is, tweak, value, where).slice(TAGS[0].length, -TAGS[1].length);
      return;
    }
}

/** `ids`: the pages that show the program. `where`: the place of the value (shared/tweaks.ts). What a running page does with it: main/board/run-page.ts. */
export function tryValue(ids: readonly string[], tweak: Tweak, value: string, where: string): void {
  for (const frame of ids.flatMap(framesOf)) {
    if (frame.contentDocument) put(frame.contentDocument, tweak, value, where);
    else frame.contentWindow?.postMessage({ set: [tweak.sets, value, where] }, "*");
  }
  redrawn();
}
