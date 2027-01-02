// The card that asks whether the agent may act in a tab that the user opened. The app asks this itself, in every mode.
import type { ReactNode } from "react";
import { shortOf } from "../../../shared/address.ts";
import type { OwnAsk } from "../../../shared/own-asks.ts";
import { useWords } from "../../context.ts";
import { answerOwn } from "../../state/own-asks.ts";
import { Look } from "../steps/go-to-page.tsx";
import { AllowCard } from "./permission-card.tsx";

export function TabCard({ task, ask }: { task: string; ask: OwnAsk & { kind: "tab" } }): ReactNode {
  const { t } = useWords();
  const { page, title, url } = ask;
  return (
    <AllowCard
      icon="web"
      title={t("允许在你打开的标签里操作吗？")}
      beside={<Look page={page} />}
      rest={[...(title ? [[t("网页"), title] as const] : []), [t("地址"), shortOf(url)]]}
      why={t("只对这个网页有效，任务结束后失效")}
      yes="允许"
      reasons={false}
      decide={(allow) => answerOwn(task, ask, allow)}
    />
  );
}
