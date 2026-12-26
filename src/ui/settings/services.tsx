// Model services and their keys. A key goes from its field to the agent, which keeps it; this app never stores or shows one.
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { ModelEntry, ProviderEntry } from "../../shared/protocol.ts";
import { ModelList } from "../compose/pickers.tsx";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { Seg } from "../parts/seg.tsx";
import { loadProviders, modelsOf, setUp } from "../state/settings.ts";
import { reason, type State } from "../state/state.ts";
import type { Word } from "../words.ts";

/** Services offered by name; pure knows the first two itself, the others need their address. */
const SERVICES: { id: string; name: string; api?: string; baseURL?: string }[] = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "deepseek", name: "DeepSeek", api: "chat", baseURL: "https://api.deepseek.com" },
];
const APIS = { chat: "OpenAI Chat", responses: "OpenAI Responses", anthropic: "Anthropic" } as const;

function Field({
  label,
  name,
  ...rest
}: {
  label: Word;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
}): ReactNode {
  const { t } = useWords();
  return (
    <label className="field">
      <span>{t(label)}</span>
      <input name={name} aria-label={t(label)} autoComplete="off" spellCheck={false} {...rest} />
    </label>
  );
}

/** Runs one thing at a time and keeps why it failed. */
function useWork(): { busy: boolean; error: string; work: (f: () => Promise<void>) => Promise<void> } {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const work = async (f: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await f();
    } catch (e) {
      setError(reason(e));
    }
    setBusy(false);
  };
  return { busy, error, work };
}

/** A service without a model of its own: choose from what it offers, or type a name when it does not say. */
function FirstModel({ provider, done }: { provider: string; done: () => void }): ReactNode {
  const { t } = useWords();
  const [models, setModels] = useState<ModelEntry[] | null>(null);
  const { busy, error, work } = useWork();
  useEffect(() => {
    modelsOf(provider).then(setModels, () => setModels([]));
  }, [provider]);
  const use = (model: string) =>
    work(async () => {
      await setUp({ provider, model });
      done();
    });
  if (!models) return <p className="hint">{t("正在读取模型列表")}</p>;
  return (
    <div className="form">
      <h2>{t("选一个模型")}</h2>
      {models.length ? (
        <ModelList models={models} pick={(m) => void use(m.id)} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const model = String(new FormData(e.currentTarget).get("model")).trim();
            if (model) void use(model);
          }}
        >
          <Field label="模型名称" name="model" required />
          <button type="submit" className="main" disabled={busy}>
            {t("保存")}
          </button>
        </form>
      )}
      {error && (
        <p className="trouble" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The key of a service, and what a service of the user's own needs besides. `id`: which one; "" for one of their own.
 * `known`: pure has it already, so only the key can change.
 */
function KeyForm({
  id,
  known,
  done,
  children,
}: {
  id: string;
  known: boolean;
  done: () => void;
  children: (ready: boolean) => ReactNode;
}): ReactNode {
  const { t } = useWords();
  const [api, setApi] = useState<keyof typeof APIS>("chat");
  const [ready, setReady] = useState(false);
  const [choose, setChoose] = useState("");
  const { busy, error, work } = useWork();
  if (choose) return <FirstModel provider={choose} done={done} />;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (busy || !form.checkValidity()) return;
    const data = new FormData(form);
    const get = (name: string) => String(data.get(name) ?? "").trim();
    const preset = SERVICES.find((s) => s.id === id);
    const address = known || (preset && !preset.baseURL) ? {} : { api: preset?.api ?? api, baseURL: preset?.baseURL ?? get("baseURL") };
    const provider = id || get("name");
    const key = get("key");
    void work(async () => {
      const inUse = await setUp({ provider, ...(key ? { key } : {}), ...address });
      form.reset();
      if (inUse) done();
      else setChoose(provider);
    });
  };
  return (
    <form className="form" noValidate onSubmit={submit} onInput={(e) => setReady(e.currentTarget.checkValidity())}>
      {!id && (
        <>
          <Field label="名称" name="name" required placeholder="deepseek" />
          <Field label="地址" name="baseURL" type="url" required placeholder="https://" />
          <div className="field">
            <span>{t("接口格式")}</span>
            <Seg label={t("接口格式")} value={api} options={Object.entries(APIS) as [keyof typeof APIS, string][]} pick={setApi} />
          </div>
        </>
      )}
      <Field label="API 密钥" name="key" type="password" required={!!id} />
      {error && (
        <p className="trouble" role="alert">
          {error}
        </p>
      )}
      {children(ready && !busy)}
    </form>
  );
}

/** The first page: which service, and its key. Nothing else is asked before work can start. */
export function Welcome(): ReactNode {
  const { t } = useWords();
  const [id, setId] = useState("openai");
  return (
    <div className="welcome scroll">
      <div>
        <img src="icon.svg" alt="" width="96" height="96" />
        <h1>{t("欢迎使用 Pure Studio")}</h1>
        <p>{t("填入一家模型服务的 API 密钥就能开始。")}</p>
        <div className="field">
          <span>{t("模型服务")}</span>
          <div className="card pickone" role="radiogroup" aria-label={t("模型服务")}>
            {[...SERVICES, { id: "", name: t("其他兼容接口") }].map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={s.id === id} onClick={() => setId(s.id)}>
                {s.name}
                {s.id === id && <Icon name="ok" />}
              </button>
            ))}
          </div>
        </div>
        <KeyForm key={id} id={id} known={false} done={() => {}}>
          {(ready) => (
            <>
              <p className="hint">{t("只保存在这台电脑上，只发给你选的这一家。")}</p>
              <button type="submit" className="main wide" disabled={!ready}>
                {t("开始使用")}
              </button>
            </>
          )}
        </KeyForm>
      </div>
    </div>
  );
}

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
