// What stands over a page that is looked at by itself: the way back, its name, and what a page without interaction lacks.
import { type ReactNode, useEffect, useRef } from "react";
import { isStill } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import type { Page } from "./pick.ts";

/** `enliven`: has the agent add interaction to this page, or to all that have none; `more`: there are others. */
export function PageHead({
  page,
  back,
  more,
  enliven,
}: {
  page: Page;
  back: () => void;
  more: boolean;
  enliven?: (all: boolean) => void;
}): ReactNode {
  const { t } = useWords();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  const still = isStill(page.html);
  return (
    <header className="page-head">
      <button ref={button} type="button" className="leads-back" title={`${t("回到白板")}  Esc`} onClick={back}>
        <Icon name="back" size={15} />
        <span className="cut">{page.text || t("网页")}</span>
      </button>
      {still && <small>{t("静态页面")}</small>}
      <span className="fill" />
      {still &&
        enliven &&
        (more ? (
          <Menu label={t("添加交互")} text={t("添加交互")}>
            {(close) =>
              [false, true].map((all) => (
                <Entry
                  key={String(all)}
                  name={t(all ? "全部静态页面" : "当前页面")}
                  pick={() => {
                    close();
                    enliven(all);
                  }}
                />
              ))
            }
          </Menu>
        ) : (
          <button type="button" className="pick" onClick={() => enliven(false)}>
            {t("添加交互")}
          </button>
        ))}
    </header>
  );
}
