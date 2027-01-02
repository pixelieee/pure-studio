// Where the numbers of a page come from: its files, when they were changed, their first rows, and the script that reckons with them.
import type { ReactNode } from "react";
import { filesOf, type Source, type Trouble } from "../../../shared/page-data.ts";
import { Code } from "../../code/code.tsx";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import { Menu } from "../../parts/menu.tsx";
import { openFile } from "../../state/view.ts";
import { clock, sizeOfTable } from "../../words.ts";
import type { Page } from "../pick.ts";
import { useSources, withData } from "./data.ts";

/** The scripts of a page, without those that hold data. */
function scriptsOf(html: string): string {
  const all = [...new DOMParser().parseFromString(html, "text/html").scripts];
  return all
    .filter((s) => !s.dataset.file)
    .map((s) => s.textContent.trim())
    .filter(Boolean)
    .join("\n\n");
}

function OneFile({ source: s, close }: { source: Source; close: () => void }): ReactNode {
  const { t, lang } = useWords();
  const why: Record<Trouble, string> = {
    gone: t("未在项目中找到此文件"),
    large: t("文件超过 5 MB，无法读取"),
    broken: t("文件内容无法解析"),
    kind: t("仅支持 CSV、TSV 和 JSON 文件"),
  };
  const open = () => {
    close();
    openFile(s.file);
  };
  const name = (
    <button type="button" className="file-name cut" title={s.file} disabled={"trouble" in s && s.trouble !== "large"} onClick={open}>
      {s.file}
    </button>
  );
  if ("trouble" in s)
    return (
      <section>
        {name}
        <p className="amiss">
          <Icon name="alert" size={14} />
          {why[s.trouble]}
        </p>
      </section>
    );
  const text = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  return (
    <section>
      {name}
      <p>
        {s.rows !== null && `${sizeOfTable(s.rows, s.columns.length, lang)} · `}
        {t("文件修改于")} {clock(s.at, Date.now(), lang)}
      </p>
      {!!s.uneven && (
        <p className="amiss">
          <Icon name="alert" size={14} />
          {lang === "zh" ? `${s.uneven} 行的列数与表头不一致` : `${s.uneven} rows do not have as many cells as the header`}
        </p>
      )}
      {!!s.first.length && (
        <div className="first-rows">
          <table>
            <thead>
              <tr>
                {s.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.first.map((r, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no other name, and keep their order
                <tr key={i}>
                  {s.columns.map((c) => (
                    <td key={c} className={typeof r[c] === "number" ? "number" : undefined}>
                      {text(r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Nothing for a page that names no files. `again`: starts one that runs anew, which reads its files too. */
export function Sources({ page, again }: { page: Page; again: (() => void) | undefined }): ReactNode {
  const { t } = useWords();
  const sources = useSources(page.html);
  if (!filesOf(page.html).length) return null;
  const amiss = sources?.some((s) => "trouble" in s);
  const label = `${t(amiss ? "数据读取失败" : "数据来源")} ${page.text || page.id}`;
  return (
    <Menu
      label={label}
      text={amiss && <small>{t("数据读取失败")}</small>}
      icon={amiss ? "alert" : "data"}
      bare
      className={amiss ? "data-of amiss" : "data-of"}
    >
      {(close) => (
        <div className="sources">
          <h6>{t("数据来源")}</h6>
          {sources?.map((s) => (
            <OneFile key={s.file} source={s} close={close} />
          ))}
          <details>
            <summary>
              {t("计算方式")}
              <Icon name="next" size={13} />
            </summary>
            <Code text={scriptsOf(page.html)} lang="js" />
          </details>
          <button type="button" className="pick" onClick={() => (again ? again() : void withData(page.html, true))}>
            {t("重新读取")}
          </button>
        </div>
      )}
    </Menu>
  );
}
