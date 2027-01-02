// The first page: which model service, and its key; or an agent of another maker, which needs none. Nothing else is asked before work can start.
import { type ReactNode, useState } from "react";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { choose } from "../../state/agents/chosen.ts";
import type { Other } from "../../state/agents/other-makers.ts";
import { save } from "../../state/settings.ts";
import type { State } from "../../state/state.ts";
import { LANGS, THEMES } from "../looks.ts";
import { KeyForm } from "./key-form.tsx";
import { SERVICES } from "./presets.ts";

export function Welcome({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const [id, setId] = useState("openai");
  const { lang, theme } = state.boot!.settings;
  const langs = LANGS.map(([v, name]) => [v, v === "system" ? t("跟随系统") : name] as const);
  const themes = THEMES.map(([v, name]) => [v, t(name)] as const);
  return (
    <div className="welcome scroll">
      <div className="tune">
        <Pick label={t("界面语言")} value={lang} options={langs} pick={(v) => save({ lang: v })} />
        <Pick label={t("主题")} value={theme} options={themes} pick={(v) => save({ theme: v })} />
      </div>
      <div className="ask-key">
        <img src="icon.svg" alt="" width="80" height="80" />
        <h1>{t("欢迎使用 Pure Studio")}</h1>
        <p>{t("填入一家模型服务的 API 密钥就能开始。")}</p>
        <div className="pickone" role="radiogroup" aria-label={t("模型服务")}>
          {[...SERVICES, { id: "", name: t("其他兼容接口") }].map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={s.id === id} onClick={() => setId(s.id)}>
              {s.name}
              {s.id === id && <Icon name="ok" />}
            </button>
          ))}
        </div>
        <KeyForm key={id} id={id} known={false} done={() => {}}>
          {(ready) => (
            <div className="go">
              <button type="submit" className="main wide" disabled={!ready}>
                {t("开始使用")}
              </button>
              <p className="hint">{t("只保存在这台电脑上，只发给你选的这一家。")}</p>
            </div>
          )}
        </KeyForm>
        <Instead others={(state.others ?? []).filter((o) => o.found)} />
      </div>
    </div>
  );
}

/** The other way in: an agent of another maker that is on this computer already, with a sign-in of its own. */
function Instead({ others }: { others: readonly Other[] }): ReactNode {
  const { t } = useWords();
  if (!others.length) return null;
  return (
    <div className="instead">
      <span>{t("或使用这台电脑上的")}</span>
      {others.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => {
            save({ guest: o.id });
            choose(o);
          }}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

/** A choice that shows only what is chosen, until it is clicked. */
function Pick<V extends string>({
  label,
  value,
  options,
  pick,
}: {
  label: string;
  value: V;
  options: readonly (readonly [V, string])[];
  pick: (v: V) => void;
}): ReactNode {
  return (
    <Menu label={label} text={value === "system" ? label : options.find(([v]) => v === value)?.[1]}>
      {(close) =>
        options.map(([v, name]) => (
          <Entry
            key={v}
            name={name}
            on={v === value}
            pick={() => {
              close();
              pick(v);
            }}
          />
        ))
      }
    </Menu>
  );
}
