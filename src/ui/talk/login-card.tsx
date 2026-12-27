// The card that asks whether the app may fill in a saved login on a page that the agent uses: at which site, and as whom.
// It asks each time, in every mode, and there is no yes for good.
import { type ReactNode, useState } from "react";
import { shortOf } from "../../shared/address.ts";
import type { OwnAsk } from "../../shared/own-asks.ts";
import { useWords } from "../context.ts";
import { exact } from "../parts/exact.ts";
import { answerOwn } from "../state/own-asks.ts";
import { AllowCard } from "./allow-card.tsx";
import { Look } from "./look.tsx";
import { useOwnTab } from "./own-tab.ts";

export function LoginCard({ task, ask }: { task: string; ask: OwnAsk & { kind: "login" } }): ReactNode {
  const { t } = useWords();
  const { page, site, names } = ask;
  const [name, setName] = useState(names[0]!);
  const several = names.length > 1;
  return (
    <AllowCard
      icon="web"
      title={t(useOwnTab(task, page) ? "允许在你打开的标签里填入登录信息吗？" : "允许填入登录信息吗？")}
      beside={<Look page={page} />}
      rest={[[t("网站"), shortOf(site)], ...(several ? [] : [[t("账号"), name] as const])]}
      choice={
        several && (
          <div className="choices scroll" role="radiogroup" aria-label={t("账号")}>
            {names.map((n) => (
              <button key={n} type="button" className="option" role="radio" aria-checked={n === name} onClick={() => setName(n)}>
                <span className="pip" />
                <span>{exact(n)}</span>
              </button>
            ))}
          </div>
        )
      }
      reasons={false}
      decide={(allow) => answerOwn(task, ask, allow, undefined, allow ? name : undefined)}
    />
  );
}
