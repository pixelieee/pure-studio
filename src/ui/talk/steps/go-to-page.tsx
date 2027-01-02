// Leads to the page that an agent uses. It works behind what the user looks at, and nothing brings its page to the front
// but this click, or one on the tab.
import type { ReactNode } from "react";
import { shortOf } from "../../../shared/address.ts";
import { useWords } from "../../context.ts";
import { tabOf } from "../../pane/tabs.ts";
import { Icon } from "../../parts/icons.tsx";
import { atHand, usePart } from "../../state/state.ts";
import { tabInFront, turnTab } from "../../state/view.ts";
import type { Told } from "../labels/browser-label.ts";

/** `known`: what the agent was told of the pages; or `page`: this one. Nothing is drawn while the page is in front, or gone. */
export function Look({ known, page }: { known?: Told | undefined; page?: string }): ReactNode {
  const { t } = useWords();
  const tab = usePart((s) => {
    const pane = atHand(s)?.pane;
    if (!pane) return undefined;
    const there = page ?? (known && [...Object.keys(known.tabs), known.last].findLast((id) => tabOf(pane, id)));
    const tab = there && tabOf(pane, there);
    return tab && tab.kind === "web" && tabInFront(s) !== tab ? tab : undefined;
  });
  if (!tab) return null;
  return (
    <button type="button" className="look" title={shortOf(tab.now.url)} onClick={() => turnTab(tab.id)}>
      <Icon name="web" size={14} />
      {t("查看网页")}
    </button>
  );
}
