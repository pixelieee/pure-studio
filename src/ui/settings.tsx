// The settings: their own sidebar, and one page at a time. Only what works is listed.
import type { ReactNode } from "react";
import type { Lang, Theme } from "../shared/bridge.ts";
import { useWords } from "./context.ts";
import { Icon, type IconName } from "./icons.tsx";
import { ANYWHERE, IN_TASK, type Shortcut } from "./keys.ts";
import { Entry, Menu } from "./menu.tsx";
import { Services } from "./services.tsx";
import { leaveSettings, openSettings, type Page, type State, save } from "./store.ts";
import type { Word } from "./words.ts";

const PAGES: [Word, [Page, Word, IconName][]][] = [
  [
    "应用",
    [
      ["general", "通用", "sliders"],
      ["keys", "快捷键", "keys"],
    ],
  ],
  ["模型和权限", [["models", "模型服务", "cube"]]],
];

export function SettingsNav({ page }: { page: Page }): ReactNode {
  const { t } = useWords();
  return (
    <nav className="rise" aria-label={t("设置")}>
      <button type="button" className="row strong" onClick={leaveSettings}>
        <Icon name="back" />
        {t("返回")}
      </button>
      <div>
        {PAGES.map(([group, pages]) => (
          <section key={group}>
            <h6>{t(group)}</h6>
            {pages.map(([id, name, icon]) => (
              <button key={id} type="button" className="row icons" aria-current={id === page} onClick={() => openSettings(id)}>
                <Icon name={icon} />
                {t(name)}
              </button>
            ))}
          </section>
        ))}
      </div>
    </nav>
  );
}

function Choice<V extends string>({
  name,
  value,
  options,
  pick,
}: {
  name: string;
  value: V;
  options: [V, string][];
  pick: (v: V) => void;
}): ReactNode {
  return (
    <div className="setting">
      <span>{name}</span>
      <Menu label={name} text={options.find(([v]) => v === value)?.[1]} className="plain">
        {(close) =>
          options.map(([v, label]) => (
            <Entry
              key={v}
              name={label}
              on={v === value}
              pick={() => {
                close();
                pick(v);
              }}
            />
          ))
        }
      </Menu>
    </div>
  );
}

const THEMES: [Theme, Word][] = [
  ["system", "跟随系统"],
  ["light", "浅色"],
  ["dark", "深色"],
];

function General({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { theme, lang, notify, hints } = state.boot!.settings;
  // A language is named in itself, so whoever needs it can find it.
  const langs: [Lang, string][] = [
    ["system", t("跟随系统")],
    ["zh", "中文"],
    ["en", "English"],
  ];
  return (
    <div className="card">
      <Choice name={t("界面语言")} value={lang} options={langs} pick={(v) => save({ lang: v })} />
      <Choice name={t("主题")} value={theme} options={THEMES.map(([v, w]) => [v, t(w)])} pick={(v) => save({ theme: v })} />
      <div className="setting">
        <span>{t("做完或等我时通知")}</span>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-label={t("做完或等我时通知")}
          aria-checked={notify}
          onClick={() => save({ notify: !notify })}
        />
      </div>
      <div className="setting">
        <span>{t("任务结束后建议归档或新开")}</span>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-label={t("任务结束后建议归档或新开")}
          aria-checked={hints}
          onClick={() => save({ hints: !hints })}
        />
      </div>
    </div>
  );
}

function Keys({ title, list }: { title?: Word; list: Shortcut[] }): ReactNode {
  const { t } = useWords();
  return (
    <section>
      {title && <h2>{t(title)}</h2>}
      <div className="card">
        {list.map((k) => (
          <div key={k.name} className="setting">
            <span>{t(k.name)}</span>
            <span className="keys">
              {k.keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Settings({ state, page }: { state: State; page: Page }): ReactNode {
  const { t } = useWords();
  const name = PAGES.flatMap(([, pages]) => pages).find(([id]) => id === page)![1];
  return (
    <div className="page scroll" key={page}>
      <h1>{t(name)}</h1>
      {page === "general" && <General state={state} />}
      {page === "keys" && (
        <>
          <Keys list={ANYWHERE} />
          <Keys title="在对话里" list={IN_TASK} />
        </>
      )}
      {page === "models" && <Services state={state} />}
    </div>
  );
}
