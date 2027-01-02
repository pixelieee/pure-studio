// The card that asks whether the app may fill in a saved login on a page that the agent uses: at which site, and as whom.
// It asks each time, in every mode, and there is no yes for good. Where none is saved, or for another, it is typed.
import { type ReactNode, useState } from "react";
import { shortOf } from "../../../shared/address.ts";
import type { OwnAsk } from "../../../shared/own-asks.ts";
import { useWords } from "../../context.ts";
import { exact } from "../../parts/exact.ts";
import { answerOwn } from "../../state/own-asks.ts";
import { Look } from "../steps/go-to-page.tsx";
import { LoginForm } from "./login-form.tsx";
import { useOwnTab } from "./opened-tab.ts";
import { AllowCard } from "./permission-card.tsx";

export function LoginCard({ task, ask }: { task: string; ask: OwnAsk & { kind: "login" } }): ReactNode {
  const { t } = useWords();
  const { page, site, names } = ask;
  const [name, setName] = useState(names[0]);
  const [other, setOther] = useState(false);
  const own = useOwnTab(task, page);
  if (other || !names.length) return <LoginForm task={task} ask={ask} chosen={other} />;
  const several = names.length > 1;
  return (
    <AllowCard
      icon="web"
      title={t(own ? "允许在你打开的标签里填入登录信息吗？" : "允许填入登录信息吗？")}
      beside={<Look page={page} />}
      rest={[[t("网站"), shortOf(site)], ...(several ? [] : [[t("账号"), names[0]!] as const])]}
      choice={
        <>
          {several && (
            <div className="choices scroll" role="radiogroup" aria-label={t("账号")}>
              {names.map((n) => (
                <button key={n} type="button" className="option" role="radio" aria-checked={n === name} onClick={() => setName(n)}>
                  <span className="pip" />
                  <span>{exact(n)}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" className="another" onClick={() => setOther(true)}>
            {t("用另一个账号")}
          </button>
        </>
      }
      reasons={false}
      decide={(allow) => answerOwn(task, ask, allow, undefined, allow ? name : undefined)}
    />
  );
}
