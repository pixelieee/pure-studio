// Who does the next task: pure, or the agent of another maker that is on this computer.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { Entry, More } from "../parts/menu.tsx";
import { choose } from "../state/chosen.ts";
import { usePart } from "../state/state.ts";
import { openSettings } from "../state/view.ts";

/** Nothing while there is no other. */
export function Who({ close }: { close: () => void }): ReactNode {
  const { t } = useWords();
  const chosen = usePart((s) => s.chosen?.id);
  const others = (usePart((s) => s.others) ?? []).filter((o) => o.found && !o.lacks);
  if (!others.length) return null;
  const pick = (who: { id: string; name: string } | null) => () => {
    close();
    choose(who);
  };
  return (
    <More name={t("换用其他 agent")} label={t("换用其他 agent")}>
      <Entry name="pure" on={!chosen} pick={pick(null)} />
      {others.map((o) => (
        <Entry key={o.id} name={o.name} on={o.id === chosen} pick={pick(o)} />
      ))}
      <hr />
      <Entry
        name={t("设置")}
        pick={() => {
          close();
          openSettings("agents", "其他 agent");
        }}
      />
    </More>
  );
}
