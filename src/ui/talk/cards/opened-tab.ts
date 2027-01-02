// Whether something is to be done in a tab that the user opened: the card that asks about it says so.
import type { PageNow } from "../../../shared/bridge.ts";
import { tabOf } from "../../pane/tabs.ts";
import { usePart } from "../../state/state.ts";

/** What the tab shows now; undefined for one of the agent's own, and for one that is not there. */
export function useOwnTab(task: string, page: string | undefined): PageNow | undefined {
  return usePart((s) => {
    const { pane } = s.tasks.find((k) => k.id === task) ?? {};
    const tab = pane && page && tabOf(pane, page);
    return tab && tab.kind === "web" && !tab.now.led ? tab.now : undefined;
  });
}
