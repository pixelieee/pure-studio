// What stands over a page that is looked at by itself: the way back, its name, the pages beside it, and for one that works a new
// start, for one without interaction what it lacks.
import { type ReactNode, useEffect, useRef } from "react";
import { isStill } from "../../../shared/board.ts";
import { useWords } from "../../context.ts";
import { PaneIcon } from "../../pane/pane-icons.tsx";
import { Icon, IconButton } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Sources } from "../data/sources.tsx";
import type { Page } from "../pick.ts";
import { SavePage } from "../saving/save-menu.tsx";

/** `all`: the pages as they are read, `look` leads to one of them. `enliven`: has the agent add interaction to this page, or to all that have none; `more`: there are others.
 *  `holds`: one that works stands still now, for another tool than the one to use it with. `again` starts it anew. */
export function PageHead({
  page,
  all,
  look,
  back,
  backTo,
  more,
  holds,
  again,
  present,
  note,
  noted,
  tune,
  tunes,
  enliven,
}: {
  page: Page;
  all: readonly Page[];
  look: (id: string) => void;
  back: () => void;
  /** The page that led to this one, and that `back` shows again; "" for the board. */
  backTo: string;
  more: boolean;
  holds: boolean;
  again: () => void;
  /** Shows it and those after it on the whole screen; `speaks`: with the view for the speaker. */
  present: (speaks: boolean) => void;
  /** Shows what the speaker says to it, or no longer. */
  note: () => void;
  noted: boolean;
  /** Shows what can be set in it, or no longer, as `tunes` says. */
  tune: () => void;
  tunes: boolean;
  enliven?: (all: boolean) => void;
}): ReactNode {
  const { t } = useWords();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  const still = isStill(page.html);
  const at = all.findIndex((s) => s.id === page.id);
  return (
    <header className="page-head">
      <button
        ref={button}
        type="button"
        className="leads-back"
        title={`${backTo ? `${t("返回")} ${backTo}` : t("回到白板")}  Esc`}
        onClick={back}
      >
        <Icon name="back" size={15} />
        <span className="cut">{page.text || t("网页")}</span>
      </button>
      {(still || holds) && <small>{t(still ? "静态页面" : "已暂停")}</small>}
      <span className="fill" />
      {!still && (
        <button type="button" className="round" aria-label={t("重新运行")} title={t("重新运行")} onClick={again}>
          <PaneIcon name="reload" size={15} />
        </button>
      )}
      <Sources page={page} again={holds ? undefined : again} />
      {!!page.tweaks?.length && !page.locked && (
        <button type="button" className="round" aria-label={t("可调项")} title={t("可调项")} aria-pressed={tunes} onClick={tune}>
          <PaneIcon name="tune" size={15} />
        </button>
      )}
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
      <Menu label={t("放映")} icon="present" bare>
        {(close) => {
          const then = (pick: () => void) => () => {
            close();
            pick();
          };
          return (
            <>
              <Entry name={t("从此页放映")} also="F5" pick={then(() => present(false))} />
              <Entry name={t("演讲者视图")} also="Alt+F5" pick={then(() => present(true))} />
              <hr />
              <Entry name={t("演讲备注")} on={noted} pick={then(note)} />
            </>
          );
        }}
      </Menu>
      <SavePage page={page} />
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
