// The settings: their own sidebar, and one page at a time. Only what works is listed.
import type { ReactNode } from "react";
import type { Lang, Notice, Size, Theme } from "../shared/bridge.ts";
import { useWords } from "./context.ts";
import { Icon, type IconName } from "./icons.tsx";
import { ANYWHERE, IN_TASK, type Shortcut } from "./keys.ts";
import { ModeMenu } from "./pickers.tsx";
import { Services } from "./services.tsx";
import { Choice, Group, Switch } from "./settings-rows.tsx";
import { leaveSettings, openSettings, type Page, type State, save, setDefaultMode } from "./store.ts";
import type { Word } from "./words.ts";

const PAGES: [Word, [Page, Word, IconName][]][] = [
  [
    "应用",
    [
      ["general", "通用", "sliders"],
      ["keys", "快捷键", "keys"],
    ],
  ],
  [
    "模型和权限",
    [
      ["models", "模型服务", "cube"],
      ["access", "权限", "hand"],
    ],
  ],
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

const THEMES: [Theme, Word][] = [
  ["system", "跟随系统"],
  ["light", "浅色"],
  ["dark", "深色"],
];

const SIZES: [Size, Word][] = [
  [0.9, "小"],
  [1, "标准"],
  [1.1, "大"],
  [1.25, "特大"],
];
const NOTICES: [Notice, Word][] = [
  ["over", "任务做完时"],
  ["waiting", "需要我决定时"],
];

function General({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { theme, lang, size, notify } = state.boot!.settings;
  // A language is named in itself, so whoever needs it can find it.
  const langs: [Lang, string][] = [
    ["system", t("跟随系统")],
    ["zh", "中文"],
    ["en", "English"],
  ];
  return (
    <>
      <Group>
        <Choice name={t("界面语言")} value={lang} options={langs} pick={(v) => save({ lang: v })} />
      </Group>
      <Group title="外观">
        <Choice name={t("主题")} value={theme} options={THEMES.map(([v, w]) => [v, t(w)])} pick={(v) => save({ theme: v })} />
        <Choice name={t("界面大小")} value={size} options={SIZES.map(([v, w]) => [v, t(w)])} pick={(v) => save({ size: v })} />
      </Group>
      <Group title="桌面通知" foot="只在窗口不在前台时通知">
        {NOTICES.map(([about, name]) => (
          <Switch key={about} name={t(name)} on={notify[about]} set={(on) => save({ notify: { ...notify, [about]: on } })} />
        ))}
      </Group>
    </>
  );
}

function Access({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  return (
    <Group title="新任务" foot="读文件从不询问。每个任务还可以在输入框里单独改。">
      <div className="setting">
        <span>{t("它能自己做什么")}</span>
        <ModeMenu className="plain" now={state.boot!.settings.mode} scope="以后的新任务都会这样。" pick={setDefaultMode} />
      </div>
    </Group>
  );
}

const Keys = ({ title, list }: { title?: Word; list: Shortcut[] }): ReactNode => {
  const { t } = useWords();
  return (
    <Group {...(title ? { title } : {})}>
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
    </Group>
  );
};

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
      {page === "access" && <Access state={state} />}
    </div>
  );
}
