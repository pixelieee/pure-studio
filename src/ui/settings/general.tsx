// The page about the app itself: how it looks, how a message is sent, what it tells the user, and which version it is.
import { type ReactNode, useState } from "react";
import type { Notice, Proposal, Settings, Size } from "../../shared/bridge.ts";
import { Code } from "../code/code.tsx";
import { useWords } from "../context.ts";
import { CALLED, PALETTES, type Palette, paletteOf } from "../parts/code-colours.ts";
import { codeFonts, drawnWith, familyOf } from "../parts/code-font.ts";
import { textOf } from "../parts/press.ts";
import { Sure } from "../parts/sure.tsx";
import { save } from "../state/settings.ts";
import { reason, type State, set } from "../state/state.ts";
import type { Word } from "../words.ts";
import { SavedLogins } from "./logins.tsx";
import { LANGS, THEMES } from "./looks.ts";
import { Choice, Group, Reveal, Switch } from "./rows.tsx";
import { SignIns } from "./sign-ins.tsx";

const SIZES: [Size, Word][] = [
  [0.9, "小"],
  [1, "标准"],
  [1.1, "大"],
  [1.25, "特大"],
];
const ENTER: [Settings["enter"], string][] = [
  ["send", textOf("Enter")],
  ["line", textOf("Ctrl+Enter")],
];
const MEANWHILE: [Settings["meanwhile"], Word][] = [
  ["answer", "立即回复"],
  ["queue", "排队"],
];
const NOTICES: [Notice, Word][] = [
  ["over", "任务完成时"],
  ["waiting", "需要我确认时"],
];

const PROPOSALS: [Proposal, Word][] = [
  ["tidy", "改动提交后归档"],
  ["long", "对话变长时新开任务"],
];

/** Has what tells one font for code from another: signs that look alike, arrows, and Chinese beside Latin. */
const SAMPLE = `// 0O 1lI 你好
const total = items
  .filter((i) => i.price >= 10 && i.kind !== "gift")
  .reduce((sum, i) => sum + i.price, 0);`;

/** What the web pages have kept, and a way to be rid of it. */
function PageData(): ReactNode {
  const { t } = useWords();
  const [asks, setAsks] = useState(false);
  const [is, setIs] = useState<"there" | "going" | "gone">("there");
  const clear = () => {
    setIs("going");
    window.studio.clearPages().then(
      () => setIs("gone"),
      (e) => {
        setIs("there");
        set({ trouble: reason(e) });
      },
    );
  };
  return (
    <div className="setting">
      <span className="said">
        {t("网页数据")}
        <small>{t("登录状态、打开过的网址、网站数据和缓存")}</small>
      </span>
      {is === "gone" ? (
        <span className="hint" role="status">
          {t("已清除")}
        </span>
      ) : (
        <button type="button" className="plain" disabled={is === "going"} onClick={() => setAsks(true)}>
          {t("清除")}
        </button>
      )}
      {asks && (
        <Sure
          title={t("清除网页数据？")}
          text={t("你会在所有网站上退出登录，打开的网页会重新加载。")}
          yes={t("清除")}
          act={clear}
          close={() => setAsks(false)}
        />
      )}
    </div>
  );
}

export function General({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { settings, shells, version } = state.boot!;
  /** The font that the user is at in the menu. */
  const [tried, setTried] = useState<string | null>(null);
  /** The same for the palette of code. */
  const [tint, setTint] = useState<Palette | null>(null);
  const { theme, lang, size, codeFont, codeColours, notify, enter, meanwhile, unfold, awake, shell, hints } = settings;
  const said = <V,>(options: [V, Word][]): [V, string][] => options.map(([v, w]) => [v, t(w)]);
  return (
    <>
      <Group title={t("外观")}>
        <Choice
          name={t("界面语言")}
          value={lang}
          options={LANGS.map(([v, name]) => [v, v === "system" ? t("跟随系统") : name])}
          pick={(v) => save({ lang: v })}
        />
        <Choice name={t("主题")} value={theme} options={said(THEMES)} pick={(v) => save({ theme: v })} />
        <Choice name={t("界面大小")} value={size} options={said(SIZES)} pick={(v) => save({ size: v })} />
        <Choice
          name={t("代码字体")}
          value={codeFonts().includes(codeFont) ? codeFont : ""}
          options={[["", "Geist Mono"], ...codeFonts().map((f): [string, string] => [f, f])]}
          pick={(v) => save({ codeFont: v })}
          drawn={familyOf}
          near={setTried}
        />
        <Choice
          name={t("代码配色")}
          value={paletteOf(codeColours)}
          options={PALETTES.map((p) => {
            const called = CALLED[p];
            return [p, typeof called === "string" ? called : t(called.word)];
          })}
          pick={(v) => save({ codeColours: v })}
          near={setTint}
        />
        <div
          className="sample"
          role="img"
          aria-label={t("代码示例")}
          data-code={tint ?? undefined}
          style={tried === null ? undefined : drawnWith(tried)}
        >
          <Code text={SAMPLE} lang="ts" />
        </div>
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
      </Group>
      <Group title={t("任务结束后建议")}>
        {PROPOSALS.map(([kind, name]) => (
          <Switch key={kind} name={t(name)} on={hints[kind]} set={(on) => save({ hints: { ...hints, [kind]: on } })} />
        ))}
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
      <Group title={t("浏览器")}>
        <SignIns />
        <PageData />
      </Group>
      <SavedLogins />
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
