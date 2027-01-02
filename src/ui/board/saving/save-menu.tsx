// The menus of what a page can be saved as, and all of them together, each with what comes of it.
import type { ReactNode } from "react";
import { useWords } from "../../context.ts";
import { Entry, Menu } from "../../parts/menu.tsx";
import { pictureOf } from "../../words.ts";
import type { Page } from "../pick.ts";
import { saveHtml, savePdf, savePicture, savePictures, savePowerPoint, saveSite } from "./save.ts";

/** Its name, what comes of it, and what saves it. */
type Kind = readonly [string, string, () => unknown];

const entries = (kinds: readonly Kind[], close: () => void): ReactNode =>
  kinds.map(([kind, note, pick]) => (
    <Entry
      key={kind}
      name={kind}
      note={note}
      pick={() => {
        close();
        pick();
      }}
    />
  ));

export function SavePage({ page, className = "" }: { page: Page; className?: string }): ReactNode {
  const { t, lang } = useWords();
  const name = page.text || page.id;
  const size = (scale: number) => pictureOf(`${Math.ceil(page.w * scale)} × ${Math.ceil(page.h * scale)}`, lang);
  const kinds: Kind[] = [
    ["PNG 1×", size(1), () => savePicture(page, 1, lang)],
    ["PNG 2×", size(2), () => savePicture(page, 2, lang)],
    ["PDF", t("文字可选中，放大不失真（.pdf）"), () => savePdf([page], name, lang)],
    ["PowerPoint", t("文字可以编辑，其余为图片（.pptx）"), () => savePowerPoint([page], name, lang)],
    ["HTML", t("网页文件（.html）"), () => saveHtml(page)],
  ];
  return (
    <Menu label={`${t("保存")} ${name}`} icon="save" bare className={className}>
      {(close) => entries(kinds, close)}
    </Menu>
  );
}

/** `pages`: as they are read on the board. `title`: what the board is about, for the name of what holds them. */
export function SaveAll({ pages, title }: { pages: readonly Page[]; title: string }): ReactNode {
  const { t, lang } = useWords();
  const kinds: Kind[] = [
    ["PDF", t("合成一个文件，每个页面一张"), () => savePdf(pages, title, lang)],
    ["PowerPoint", t("每个页面一张，带演讲备注，文字可以编辑"), () => savePowerPoint(pages, title, lang)],
    ["PNG 2×", t("存为文件夹，每个页面一张图片"), () => savePictures(pages, title, lang)],
    ["HTML", t("存为文件夹，页面之间可以跳转"), () => saveSite(pages, title)],
  ];
  return (
    <Menu label={t("保存全部页面")} icon="save" bare className="save-all">
      {(close) => (
        <>
          <h6>{t("保存全部页面")}</h6>
          {entries(kinds, close)}
        </>
      )}
    </Menu>
  );
}
