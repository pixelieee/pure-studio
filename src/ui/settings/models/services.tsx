// Model services on the settings page: which there are, which have a key, and whether it works.

import { type ReactNode, useEffect, useState } from "react";
import type { Kept, ProviderCheck, ProviderEntry } from "../../../shared/protocol.ts";
import { useWords } from "../../context.ts";
import { Spinner } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Motion } from "../../parts/motion.tsx";
import { Soon } from "../../parts/soon.tsx";
import { Sure } from "../../parts/sure.tsx";
import { checkService, dropService, loadProviders } from "../../state/settings.ts";
import { reason, type State } from "../../state/state.ts";
import { CHECKS } from "../../talk/after/failure-text.ts";
import type { Word } from "../../words.ts";
import { Trouble } from "../extensions/parts.tsx";
import { Dictation } from "./dictation.tsx";
import { KeyForm } from "./key-form.tsx";
import { SERVICES } from "./presets.ts";

const modelsIn = (n: number, lang: "zh" | "en") => (lang === "zh" ? `${n} 个模型` : `${n} ${n === 1 ? "model" : "models"}`);

/** How a service stands: with what came of a test, if there was one. */
function Standing({ check, configured, models }: { check: ProviderCheck | null; configured: boolean; models: number }): ReactNode {
  const { t, lang } = useWords();
  const failed = check && CHECKS[check.result];
  if (failed)
    return (
      <span className="hint bad" title={check.message}>
        {t(failed.says)}
      </span>
    );
  const count = check?.models || models;
  const says: Word = !configured ? "未设置" : check?.result === "ok" ? "已连接" : "已设置";
  const tested = check?.result === "unknown" ? [t("它不提供模型列表，发一条消息才知道")] : [];
  return <span className="hint">{[t(says), ...(configured && count ? [modelsIn(count, lang)] : []), ...tested].join(" · ")}</span>;
}

const STAYS: Record<Kept["reason"], Word> = {
  environment: "环境变量里还有它的密钥，要在那里删：",
  shared: "还有别的服务在用，没有删：",
  unused: "还留着一个名字相近、没有服务在用的密钥：",
};

/** A service that was removed, and what is still there of it. */
interface Dropped {
  title: string;
  kept: Kept[];
}

/** Below the list, as the service itself may not be in it any more. */
function Left({ title, kept }: Dropped): ReactNode {
  const { t, lang } = useWords();
  if (!kept.length) return null;
  const reasons = [...new Set(kept.map((k) => k.reason))];
  const all = reasons.map((why) => `${t(STAYS[why])}${kept.flatMap((k) => (k.reason === why ? [k.name] : [])).join(", ")}`);
  return (
    <p className="hint stays" role="status">
      {lang === "zh" ? `已移除 ${title}。${all.join("；")}。` : `Removed ${title}. ${all.join("; ")}.`}
    </p>
  );
}

function Service({
  id,
  title,
  known,
  models = 0,
  dropped = () => {},
}: {
  id: string;
  title: string;
  known?: ProviderEntry | undefined;
  /** How many models it offers, as far as that is known. */
  models?: number;
  dropped?: (what: Dropped) => void;
}): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  const [going, setGoing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [check, setCheck] = useState<ProviderCheck | null>(null);
  const [trouble, setTrouble] = useState("");
  const close = () => setOpen(false);
  const test = async () => {
    setTesting(true);
    setCheck(await checkService(id));
    setTesting(false);
  };
  const drop = async () => {
    setCheck(null);
    try {
      dropped({ title, kept: await dropService(id) });
    } catch (e) {
      setTrouble(reason(e));
    }
  };
  const entry = (name: Word, act: () => void, close: () => void) => (
    <Entry
      name={t(name)}
      on={false}
      pick={() => {
        close();
        setTrouble("");
        act();
      }}
    />
  );
  return (
    <div className="service">
      <div className="setting">
        <span>{title}</span>
        {!open && (
          <span className="right">
            {testing ? (
              <Spinner label={t("正在测试")} />
            ) : (
              id && <Standing check={check} configured={!!known?.configured} models={models} />
            )}
            {known?.configured ? (
              <Menu label={`${title} ${t("更多")}`} icon="more" bare>
                {(close) => (
                  <>
                    {entry("测试", () => void test(), close)}
                    {entry("更换密钥", () => setOpen(true), close)}
                    {entry("移除", () => setGoing(true), close)}
                  </>
                )}
              </Menu>
            ) : (
              <button type="button" className="plain" onClick={() => setOpen(true)}>
                {t("添加")}
              </button>
            )}
          </span>
        )}
      </div>
      <Trouble>{trouble}</Trouble>
      <Motion on={open} kind="grow">
        <KeyForm
          id={id}
          known={!!known}
          done={() => {
            close();
            setCheck(null);
          }}
        >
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
      {going && (
        <Sure
          title={lang === "zh" ? `移除 ${title}？` : `Remove ${title}?`}
          text={t("它的密钥会从这台电脑上删除，对话会保留。")}
          yes={t("移除")}
          act={() => void drop()}
          close={() => setGoing(false)}
        />
      )}
    </div>
  );
}

/** The part of the settings page about services; nothing with an agent that cannot tell. */
export function Services({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const [asked, setAsked] = useState(false);
  useEffect(() => void loadProviders().then(() => setAsked(true)), []);
  const [dropped, setDropped] = useState<Dropped | null>(null);
  const known = state.providers;
  if (!known) return asked ? null : <Soon />;
  const own = known.filter((p) => !SERVICES.some((s) => s.id === p.name));
  return (
    <>
      <section>
        <div className="card">
          {[...SERVICES, ...own.map((p) => ({ id: p.name, name: p.name }))].map((s) => (
            <Service
              key={s.id}
              id={s.id}
              title={s.name}
              known={known.find((p) => p.name === s.id)}
              models={state.models?.filter((m) => m.provider === s.id).length}
              dropped={setDropped}
            />
          ))}
          <Service id="" title={t("其他兼容接口")} />
        </div>
        <p className="hint">{t("密钥只保存在这台电脑上，只发给对应的服务。")}</p>
        {dropped && <Left {...dropped} />}
      </section>
      <Dictation known={known} voice={state.boot!.settings.voice} />
    </>
  );
}
