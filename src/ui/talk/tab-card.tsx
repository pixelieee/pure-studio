// The card that asks whether the agent may act in a tab that the user opened. The app asks this itself, in every mode.
import type { ReactNode } from "react";
import { shortOf } from "../../shared/address.ts";
import { useWords } from "../context.ts";
import { answerPage } from "../state/page-asks.ts";
import type { Task } from "../state/state.ts";
import { AllowCard } from "./allow-card.tsx";
import { Look } from "./look.tsx";
import type { Ask } from "./thread.ts";

export function TabCard({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "page" }> }): ReactNode {
  const { t } = useWords();
  const { page, title, url } = ask.question;
  return (
    <AllowCard
      icon="web"
      title={t("允许在你打开的标签里操作吗？")}
      beside={<Look page={page} />}
      rest={[...(title ? [[t("网页"), title] as const] : []), [t("地址"), shortOf(url)]]}
      why={t("只对这个网页有效，任务结束后失效")}
      yes="允许"
      reasons={false}
      decide={(allow) => answerPage(task.id, ask.id, allow ? "yes" : null)}
    />
  );
}
