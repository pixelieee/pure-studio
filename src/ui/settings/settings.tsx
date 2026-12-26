// The settings: their own sidebar, and one page at a time. Only what works is listed.
import { type ReactNode, useEffect } from "react";
import type { Lang, Notice, Size, Theme } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { Icon, type IconName } from "../icons.tsx";
import { ANYWHERE, IN_TASK, type Shortcut } from "../keys.ts";
import { Entry, Menu } from "../menu.tsx";
import { ModeMenu } from "../pickers.tsx";
import { Services } from "../services.tsx";
import { aim, leaveSettings, loadConfig, openSettings, type Page, type State, save, setDefaultMode } from "../store.ts";
import type { Word } from "../words.ts";
import { Conversation, Guarded, NextModel } from "./config.tsx";
import { Hooks, InstructionFiles, Servers, Skills } from "./extensions.tsx";
import { Choice, Group, Switch } from "./rows.tsx";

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
      ["conversation", "对话", "reply"],
    ],
  ],
  [
    "扩展",
    [
      ["instructions", "指令文件", "book"],
      ["skills", "技能", "bolt"],
      ["servers", "MCP 服务器", "plug"],
      ["hooks", "钩子", "hook"],
    ],
  ],
];

/** What only a pure that tells its settings can fill. */
const NEEDS_CONFIG: Page[] = ["conversation", "instructions", "skills", "servers", "hooks"];
/** What differs from one project to the next. */
const BY_PROJECT: Page[] = ["instructions", "skills", "servers", "hooks"];

export function SettingsNav({ page, config }: { page: Page; config: boolean }): ReactNode {
  const { t } = useWords();
  return (
    <nav className="rise" aria-label={t("设置")}>
      <button type="button" className="row strong" onClick={leaveSettings}>
        <Icon name="back" />
        {t("返回")}
      </button>
      <div>
        {PAGES.map(([group, all]) => [group, all.filter(([id]) => config || !NEEDS_CONFIG.includes(id))] as const)
          .filter(([, pages]) => pages.length)
          .map(([group, pages]) => (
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
      <Group title={t("外观")}>
        <Choice name={t("主题")} value={theme} options={THEMES.map(([v, w]) => [v, t(w)])} pick={(v) => save({ theme: v })} />
        <Choice name={t("界面大小")} value={size} options={SIZES.map(([v, w]) => [v, t(w)])} pick={(v) => save({ size: v })} />
      </Group>
      <Group title={t("桌面通知")} foot={t("只在窗口不在前台时通知")}>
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
    <>
      <Group title={t("新任务")} foot={t("读文件从不询问。每个任务还可以在输入框里单独改。")}>
        <div className="setting">
          <span>{t("它能自己做什么")}</span>
          <ModeMenu className="plain" now={state.boot!.settings.mode} scope="以后的新任务都会这样。" pick={setDefaultMode} />
        </div>
      </Group>
      {state.config && <Guarded config={state.config} />}
    </>
  );
}

const Keys = ({ title, list }: { title?: Word; list: Shortcut[] }): ReactNode => {
  const { t } = useWords();
  return (
    <Group {...(title ? { title: t(title) } : {})}>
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

/** Whose instructions, skills, servers and hooks are shown; the next task starts there too. */
function Projects({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { projects } = state.boot!.settings;
  if (projects.length < 2 || !state.project) return null;
  const name = (path: string) => path.split(/[\\/]/).findLast(Boolean) ?? path;
  return (
    <Menu label={t("项目")} text={name(state.project)} icon="folder">
      {(close) =>
        projects.map((p) => (
          <Entry
            key={p}
            name={name(p)}
            on={p === state.project}
            pick={() => {
              close();
              aim(p);
            }}
          />
        ))
      }
    </Menu>
  );
}

export function Settings({ state, page }: { state: State; page: Page }): ReactNode {
  const { t } = useWords();
  const { config } = state;
  const project = state.project ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: another project may set it otherwise
  useEffect(() => void loadConfig(), [project]);
  const name = PAGES.flatMap(([, pages]) => pages).find(([id]) => id === page)![1];
  return (
    <div className="page scroll" key={page}>
      <div className="title-row">
        <h1>{t(name)}</h1>
        {BY_PROJECT.includes(page) && <Projects state={state} />}
      </div>
      {state.trouble && (
        <p className="trouble" role="alert">
          {state.trouble}
        </p>
      )}
      {page === "general" && <General state={state} />}
      {page === "keys" && (
        <>
          <Keys list={ANYWHERE} />
          <Keys title="在对话里" list={IN_TASK} />
        </>
      )}
      {page === "models" && (
        <>
          {config?.model.value && <NextModel state={state} config={config} />}
          <Services state={state} />
        </>
      )}
      {page === "access" && <Access state={state} />}
      {page === "conversation" && config && <Conversation config={config} />}
      {page === "instructions" && <InstructionFiles project={project} />}
      {page === "skills" && <Skills project={project} />}
      {page === "servers" && <Servers project={project} />}
      {page === "hooks" && <Hooks project={project} />}
    </div>
  );
}
