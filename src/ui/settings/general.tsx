// The page about the app itself: how it looks, how a message is sent, what it tells the user, and which version it is.
import type { ReactNode } from "react";
import type { Lang, Notice, Settings, Size, Theme } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { save } from "../state/settings.ts";
import type { State } from "../state/state.ts";
import type { Word } from "../words.ts";
import { Choice, Group, Reveal, Switch } from "./rows.tsx";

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
const ENTER: [Settings["enter"], string][] = [
  ["send", "Enter"],
  ["line", "Ctrl+Enter"],
];
const MEANWHILE: [Settings["meanwhile"], Word][] = [
  ["answer", "立即回复"],
  ["queue", "排队"],
];
const NOTICES: [Notice, Word][] = [
  ["over", "任务完成时"],
  ["waiting", "需要我确认时"],
];

export function General({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { settings, shells, version } = state.boot!;
  const { theme, lang, size, notify, enter, meanwhile, unfold, awake, shell, hints } = settings;
  // A language is named in itself, so whoever needs it can find it.
  const langs: [Lang, string][] = [
    ["system", t("跟随系统")],
    ["zh", "中文"],
    ["en", "English"],
  ];
  const said = <V,>(options: [V, Word][]): [V, string][] => options.map(([v, w]) => [v, t(w)]);
  return (
    <>
      <Group title={t("外观")}>
        <Choice name={t("界面语言")} value={lang} options={langs} pick={(v) => save({ lang: v })} />
        <Choice name={t("主题")} value={theme} options={said(THEMES)} pick={(v) => save({ theme: v })} />
        <Choice name={t("界面大小")} value={size} options={said(SIZES)} pick={(v) => save({ size: v })} />
      </Group>
      <Group title={t("消息")}>
        <Choice name={t("发送用")} value={enter} options={ENTER} pick={(v) => save({ enter: v })} />
        <Choice
          name={t("任务进行中发的消息")}
          note={t(meanwhile === "answer" ? "先回复你，任务继续并会看到这条消息" : "当前任务完成后处理")}
          value={meanwhile}
          options={said(MEANWHILE)}
          pick={(v) => save({ meanwhile: v })}
        />
        <Switch name={t("完成后收起过程")} on={!unfold} set={(on) => save({ unfold: !on })} />
        <Switch name={t("任务结束后建议归档或新开")} on={hints} set={(on) => save({ hints: on })} />
      </Group>
      <Group title={t("桌面通知")} foot={t("仅当窗口不在前台时通知")}>
        {NOTICES.map(([about, name]) => (
          <Switch key={about} name={t(name)} on={notify[about]} set={(on) => save({ notify: { ...notify, [about]: on } })} />
        ))}
      </Group>
      <Group title={t("电脑")}>
        <Switch name={t("任务进行时阻止睡眠")} on={awake} set={(on) => save({ awake: on })} />
        {shells.length > 1 && (
          <Choice
            name={t("终端")}
            value={shells.some((s) => s.id === shell) ? shell : shells[0]!.id}
            options={shells.map((s) => [s.id, s.name])}
            pick={(v) => save({ shell: v })}
          />
        )}
      </Group>
      <Group title={t("关于")}>
        <div className="setting">
          <span>Pure Studio</span>
          <span className="hint">{version}</span>
        </div>
        {state.configFile && (
          <div className="setting">
            <span className="said">
              {t("agent 的设置文件")}
              <small className="mono">{state.configFile}</small>
            </span>
            <Reveal path={state.configFile} />
          </div>
        )}
      </Group>
    </>
  );
}
