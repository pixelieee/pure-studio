// What stands above a page on the board: its name, and what can be done with it. It runs right where it is.
import type { ReactNode } from "react";
import { isStill } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { PaneIcon } from "../pane/pane-icons.tsx";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { set } from "../state/state.ts";
import type { Page } from "./pick.ts";
import { pageImage } from "./picture.ts";
import { inWindow, NAMED, type View } from "./view.ts";

/** Asks where to put it, as the system does. */
async function save(name: string, address: string): Promise<void> {
  const link = document.createElement("a");
  link.href = address;
  link.download = name.replace(/[\\/:*?"<>|]/g, " ").trim() || "page";
  link.click();
}

const documentOf = (html: string): string => `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

export function PageBar({
  page,
  view,
  runs,
  run,
  stop,
  whole,
}: {
  page: Page;
  view: View;
  runs: boolean;
  /** Runs it, from its beginning if it runs already. */
  run: () => void;
  stop: () => void;
  whole: () => void;
}): ReactNode {
  const { t } = useWords();
  const { x, y } = inWindow(view, page);
  const name = page.text || page.id;
  const act = (what: string) => ({ "aria-label": `${what} ${name}`, title: what });
  return (
    <div className="page-name" data-of={page.id} style={{ left: x, top: y - NAMED, width: page.w * view.scale }}>
      <span className="cut">{page.text}</span>
      {runs ? (
        <>
          <button type="button" {...act(t("停止"))} onClick={stop}>
            <i />
          </button>
          <button type="button" className="spare" {...act(t("重新运行"))} onClick={run}>
            <PaneIcon name="reload" size={15} />
          </button>
        </>
      ) : (
        !isStill(page.html) && (
          <button type="button" {...act(t("运行页面"))} onClick={run}>
            <Icon name="play" size={14} />
          </button>
        )
      )}
      <button type="button" {...act(t("单独查看"))} onClick={whole}>
        <PaneIcon name="wide" size={15} />
      </button>
      <Menu label={`${t("保存")} ${name}`} icon="save" bare className="spare">
        {(close) => (
          <>
            <Entry
              name={t("存为图片")}
              on={false}
              pick={() => {
                close();
                pageImage(page, 2).then(
                  (picture) => save(`${name}.png`, picture),
                  () => set({ trouble: t("无法将这个页面存为图片") }),
                );
              }}
            />
            <Entry
              name={t("存为网页")}
              on={false}
              pick={() => {
                close();
                void save(`${name}.html`, documentOf(page.html));
              }}
            />
          </>
        )}
      </Menu>
    </div>
  );
}

/** The pages that can be run, by their names. */
export function RunMenu({ pages, pick }: { pages: readonly Page[]; pick: (id: string) => void }): ReactNode {
  const { t } = useWords();
  return (
    <Menu label={t("选择要运行的页面")} icon="play" bare>
      {(close) =>
        pages.map((s) => (
          <Entry
            key={s.id}
            name={s.text || s.id}
            pick={() => {
              close();
              pick(s.id);
            }}
          />
        ))
      }
    </Menu>
  );
}
