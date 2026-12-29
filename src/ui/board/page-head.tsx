// What stands over a page that is looked at by itself: the way back, its name, the pages beside it, and what a page without interaction lacks.
import { type ReactNode, useEffect, useRef } from "react";
import { isStill } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import type { Page } from "./pick.ts";

/** `all`: the pages as they are read, `look` leads to one of them. `enliven`: has the agent add interaction to this page, or to all that have none; `more`: there are others. */
export function PageHead({
  page,
  all,
  look,
  back,
  more,
  enliven,
}: {
  page: Page;
  all: readonly Page[];
  look: (id: string) => void;
  back: () => void;
  more: boolean;
  enliven?: (all: boolean) => void;
}): ReactNode {
  const { t } = useWords();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  const still = isStill(page.html);
  const at = all.findIndex((s) => s.id === page.id);
  return (
    <header className="page-head">
      <button ref={button} type="button" className="leads-back" title={`${t("回到白板")}  Esc`} onClick={back}>
        <Icon name="back" size={15} />
        <span className="cut">{page.text || t("网页")}</span>
      </button>
      {still && <small>{t("静态页面")}</small>}
      <span className="fill" />
      {all.length > 1 && (
        <div className="page-turn">
          <IconButton name="back" size={15} label={`${t("上一页")}  ←`} off={at < 1} onClick={() => look(all[at - 1]!.id)} />
          <Menu label={t("页面")} text={`${at + 1} / ${all.length}`}>
            {(close) =>
              all.map((s) => (
                <Entry
                  key={s.id}
                  name={s.text || s.id}
                  on={s.id === page.id}
                  pick={() => {
                    close();
                    look(s.id);
                  }}
                />
              ))
            }
          </Menu>
          <IconButton name="next" size={15} label={`${t("下一页")}  →`} off={at === all.length - 1} onClick={() => look(all[at + 1]!.id)} />
        </div>
      )}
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
