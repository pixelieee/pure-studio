// The bar below a document that is edited: what the words are, how they look, and the steps back and forth.
import { type ReactNode, useState } from "react";
import { useWords } from "../../../context.ts";
import { Icon, IconButton, type IconName } from "../../../parts/icons.tsx";
import { Entry, Menu } from "../../../parts/menu.tsx";
import type { Word } from "../../../words.ts";
import type { Here, Listed, Look, Made } from "./does.ts";

/** What one does with it. */
export interface Acts {
  look: (l: Look) => void;
  list: (l: Listed) => void;
  make: (m: Made) => void;
  /** To an address; "" takes the link away. */
  link: (href: string) => void;
  undo: () => void;
  redo: () => void;
}

const MADE: readonly [Made, Word][] = [
  ["p", "正文"],
  ["h1", "标题 1"],
  ["h2", "标题 2"],
  ["h3", "标题 3"],
  ["quote", "引用"],
  ["code", "代码块"],
];
const PUT: readonly [Made, Word][] = [
  ["table", "表格"],
  ["rule", "分隔线"],
];
const LOOKS: readonly [Look, Word, string, ReactNode][] = [
  ["strong", "粗体", "Ctrl+B", <b key="b">B</b>],
  ["em", "斜体", "Ctrl+I", <i key="i">I</i>],
  ["del", "删除线", "Ctrl+Shift+X", <s key="s">S</s>],
  ["code", "行内代码", "Ctrl+E", <Icon key="c" name="code" />],
];
const LISTS: readonly [Listed, Word, IconName][] = [
  ["bullets", "项目符号", "list"],
  ["numbers", "编号", "numbers"],
  ["ticks", "待办列表", "ticks"],
];

/** A press on the bar leaves the cursor in the document. */
const stay = (e: { preventDefault: () => void }) => e.preventDefault();

export function Bar({ here, steps, acts }: { here: Here; steps: { back: boolean; again: boolean }; acts: Acts }): ReactNode {
  const { t } = useWords();
  const [linking, setLinking] = useState<string | null>(null);
  if (linking !== null)
    return (
      <form
        className="format"
        onSubmit={(e) => {
          e.preventDefault();
          acts.link(linking.trim());
          setLinking(null);
        }}
      >
        <input
          type="text"
          ref={(field) => field?.focus()}
          aria-label={t("链接地址")}
          placeholder={t("链接地址")}
          value={linking}
          onChange={(e) => setLinking(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setLinking(null);
          }}
        />
        <button type="submit" className="round" aria-label={t("添加")} title={t("添加")}>
          <Icon name="ok" />
        </button>
        <IconButton name="x" label={t("取消")} onClick={() => setLinking(null)} />
      </form>
    );
  const name = MADE.find(([m]) => m === here.made)?.[1] ?? (here.made === "table" ? "表格" : "标题");
  const button = (what: string, label: string, on: boolean, does: () => void, sign: ReactNode, off = false) => (
    <button
      key={what}
      type="button"
      className="round"
      data-does={what}
      aria-label={label}
      aria-pressed={on}
      title={label}
      disabled={off}
      onClick={does}
    >
      {sign}
    </button>
  );
  const plain = here.made !== "code";
  return (
    <div className="format" role="toolbar" aria-label={t("格式")} onMouseDown={stay}>
      <Menu label={t("段落样式")} text={t(name)}>
        {(close) => {
          const entry = ([made, word]: readonly [Made, Word], on: boolean) => (
            <Entry
              key={made}
              name={t(word)}
              on={on}
              pick={() => {
                close();
                acts.make(made);
              }}
            />
          );
          return (
            <>
              {MADE.map((m) => entry(m, here.made === m[0]))}
              <hr />
              <h6>{t("插入")}</h6>
              {PUT.map((m) => entry(m, false))}
            </>
          );
        }}
      </Menu>
      <span className="split" />
      {LOOKS.map(([l, word, keys, sign]) => button(l, `${t(word)}  ${keys}`, here.looks.includes(l), () => acts.look(l), sign, !plain))}
      {button(
        "link",
        t("添加链接"),
        here.link !== null,
        () => setLinking(here.link ?? ""),
        <Icon name="link" />,
        !here.words && here.link === null,
      )}
      <span className="split" />
      {LISTS.map(([l, word, icon]) =>
        button(l, t(word), here.list === l, () => acts.list(l), <Icon name={icon} />, !plain || here.made === "table"),
      )}
      <span className="split" />
      {button("undo", `${t("撤销")}  Ctrl+Z`, false, acts.undo, <Icon name="undo" />, !steps.back)}
      {button("redo", `${t("重做")}  Ctrl+Y`, false, acts.redo, <Icon name="undo" />, !steps.again)}
    </div>
  );
}
