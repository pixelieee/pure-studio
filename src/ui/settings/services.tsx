// Model services on the settings page: which there are, and which have a key.
import { type ReactNode, useEffect, useState } from "react";
import type { ProviderEntry } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Motion } from "../parts/motion.tsx";
import { loadProviders } from "../state/settings.ts";
import type { State } from "../state/state.ts";
import { KeyForm } from "./key-form.tsx";
import { SERVICES } from "./presets.ts";

function Service({
  id,
  title,
  known,
  models = 0,
}: {
  id: string;
  title: string;
  known?: ProviderEntry | undefined;
  /** How many models it offers, as far as that is known. */
  models?: number;
}): ReactNode {
  const { t, lang } = useWords();
  const ready = lang === "zh" ? `${models} 个模型` : `${models} ${models === 1 ? "model" : "models"}`;
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div className="service">
      <div className="setting">
        <span>{title}</span>
        {!open && (
          <span className="right">
            {id && <span className="hint">{!known?.configured ? t("未设置") : models ? ready : t("已设置")}</span>}
            <button type="button" className="plain" onClick={() => setOpen(true)}>
              {t(known?.configured ? "更换密钥" : "添加")}
            </button>
          </span>
        )}
      </div>
      <Motion on={open} kind="grow">
        <KeyForm id={id} known={!!known} done={close}>
          {(ready) => (
            <div className="buttons">
              <button type="button" className="plain" onClick={close}>
                {t("取消")}
              </button>
              <button type="submit" className="main" disabled={!ready}>
                {t("保存")}
              </button>
            </div>
          )}
        </KeyForm>
      </Motion>
    </div>
  );
}

/** The part of the settings page about services; nothing with an agent that cannot tell. */
export function Services({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  useEffect(() => void loadProviders(), []);
  const known = state.providers;
  if (!known) return null;
  const own = known.filter((p) => !SERVICES.some((s) => s.id === p.name));
  return (
    <section>
      <div className="card">
        {[...SERVICES, ...own.map((p) => ({ id: p.name, name: p.name }))].map((s) => (
          <Service
            key={s.id}
            id={s.id}
            title={s.name}
            known={known.find((p) => p.name === s.id)}
            models={state.models?.filter((m) => m.provider === s.id).length}
          />
        ))}
        <Service id="" title={t("其他兼容接口")} />
      </div>
      <p className="hint">{t("密钥只保存在这台电脑上，只发给对应的服务。")}</p>
    </section>
  );
}
