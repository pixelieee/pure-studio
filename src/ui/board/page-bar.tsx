// What stands above a page on the board: its name, and what can be done with it. It runs right where it is.
import type { ReactNode } from "react";
import { isStill } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { PaneIcon } from "../pane/pane-icons.tsx";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { set } from "../state/state.ts";
import { pictureOf } from "../words.ts";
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

/** What a page can be saved as, each with what comes of it. */
export function SavePage({ page, className = "" }: { page: Page; className?: string }): ReactNode {
  const { t, lang } = useWords();
  const name = page.text || page.id;
  const picture = (scale: number) =>
    void pageImage(page, scale).then(
      (made) => save(`${name}@${scale}x.png`, made),
      () => set({ trouble: t("无法将这个页面存为图片") }),
    );
  const size = (scale: number) => `${Math.ceil(page.w * scale)} × ${Math.ceil(page.h * scale)}`;
  return (
    <Menu label={`${t("保存")} ${name}`} icon="save" bare className={className}>
      {(close) =>
        (
          [
            ["PNG 1×", pictureOf(size(1), lang), () => picture(1)],
            ["PNG 2×", pictureOf(size(2), lang), () => picture(2)],
            ["HTML", t("网页文件（.html）"), () => void save(`${name}.html`, documentOf(page.html))],
          ] as const
        ).map(([kind, note, pick]) => (
          <Entry
            key={kind}
            name={kind}
            note={note}
            pick={() => {
              close();
              pick();
            }}
          />
        ))
      }
    </Menu>
  );
}

export function PageBar({
  page,
  view,
  runs,
  leads,
  back,
  run,
  stop,
  whole,
  tune,
  tunes,
  unlock,
}: {
  page: Page;
  view: View;
  runs: boolean;
  /** The name of the page that it has led to and that is shown in its place, or "". */
  leads: string;
  /** Shows the page itself again. */
  back: () => void;
  /** Runs it, from its beginning if it runs already. */
  run: () => void;
  stop: () => void;
  whole: () => void;
  /** Shows what can be set in it, or no longer, as `tunes` says. */
  tune: () => void;
  tunes: boolean;
  /** Of one that is locked. */
  unlock: (() => void) | undefined;
}): ReactNode {
  const { t } = useWords();
  const { x, y } = inWindow(view, page);
  const name = page.text || page.id;
  const act = (what: string) => ({ "aria-label": `${what} ${name}`, title: what });
  return (
    <div className="page-name" data-of={page.id} style={{ left: x, top: y - NAMED, width: page.w * view.scale }}>
      {leads && (
        <button type="button" {...act(t("返回"))} onClick={back}>
          <Icon name="back" size={14} />
        </button>
      )}
      <span className="cut" title={leads && `${name} › ${leads}`}>
        {leads || page.text}
      </span>
      {unlock && (
        <button type="button" {...act(t("解除锁定"))} onClick={unlock}>
          <PaneIcon name="lock" size={14} />
        </button>
      )}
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
      {!!page.tweaks?.length && !page.locked && (
        <button type="button" {...act(t("可调项"))} aria-pressed={tunes} onClick={tune}>
          <PaneIcon name="tune" size={15} />
        </button>
      )}
      <button type="button" {...act(t("单独查看"))} onClick={whole}>
        <PaneIcon name="wide" size={15} />
      </button>
      <SavePage page={page} className="spare" />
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
