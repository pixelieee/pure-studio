// The card that asks whether the agent may act in a tab that the user opened. The app asks this itself, in every mode.
import { type ReactNode, useRef } from "react";
import { shortOf } from "../../shared/address.ts";
import { useWords } from "../context.ts";
import { keysOf } from "../keys.ts";
import { exact } from "../parts/exact.ts";
import { Icon } from "../parts/icons.tsx";
import { answerPage } from "../state/page-asks.ts";
import type { Task } from "../state/state.ts";
import { message } from "./card.ts";
import { useCardKeys } from "./card-keys.ts";
import { Look } from "./look.tsx";
import type { Ask } from "./thread.ts";

export function TabCard({ task, ask }: { task: Task; ask: Extract<Ask, { kind: "page" }> }): ReactNode {
  const { t } = useWords();
  const card = useRef<HTMLElement>(null);
  const { page, title, url } = ask.question;
  const done = (may: boolean) => {
    if (card.current?.contains(document.activeElement)) message()?.focus();
    answerPage(task.id, ask.id, may ? "yes" : null);
  };
  const keys = useCardKeys(card, () => done(true));
  return (
    <section ref={card} className="ask" aria-label={t("待确认")} onKeyDown={keys}>
      <div className="asking">
        <span className="badge">
          <Icon name="web" />
        </span>
        <h2>{t("允许在你打开的标签里操作吗？")}</h2>
        <Look page={page} />
      </div>
      <div className="told scroll">
        <dl className="rest">
          {title && (
            <div>
              <dt>{t("网页")}</dt>
              <dd>{exact(title)}</dd>
            </div>
          )}
          <div>
            <dt>{t("地址")}</dt>
            <dd>{exact(shortOf(url))}</dd>
          </div>
        </dl>
        <p className="why">{t("只对这个网页有效，任务结束后失效")}</p>
      </div>
      <div className="buttons">
        <button type="button" className="plain no" onClick={() => done(false)}>
          {t("拒绝")}
        </button>
        <button type="button" className="main once" title={keysOf("允许一次")} onClick={() => done(true)}>
          {t("允许")}
        </button>
      </div>
    </section>
  );
}
