// The app's own settings. What the agent does is set where the agent keeps it.
import type { ReactNode } from "react";
import type { Lang, Theme } from "../shared/bridge.ts";
import { useWords } from "./context.ts";
import { Services } from "./services.tsx";
import { type State, save } from "./store.ts";
import type { Word } from "./words.ts";

const THEMES: [Theme, Word][] = [
  ["system", "跟随系统"],
  ["light", "浅色"],
  ["dark", "深色"],
];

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
      <div className="seg" role="radiogroup" aria-label={name}>
        {options.map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => pick(v)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Settings({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const { theme, lang } = state.boot!.settings;
  // A language is named in itself, so whoever needs it can find it.
  const langs: [Lang, string][] = [
    ["system", t("跟随系统")],
    ["zh", "中文"],
    ["en", "English"],
  ];
  return (
    <div className="page scroll">
      <h1>{t("设置")}</h1>
      <div className="card">
        <Choice name={t("外观")} value={theme} options={THEMES.map(([v, w]) => [v, t(w)])} pick={(v) => save({ theme: v })} />
        <Choice name={t("语言")} value={lang} options={langs} pick={(v) => save({ lang: v })} />
      </div>
      <Services state={state} />
    </div>
  );
}
