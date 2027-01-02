// The key of a model service, and the address of one of the user's own. A key goes from its field to the agent, which
// keeps it; this app never stores or shows one.
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { ModelEntry } from "../../../shared/protocol.ts";
import { ModelList } from "../../compose/model-menu.tsx";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import { Motion } from "../../parts/motion.tsx";
import { Seg } from "../../parts/seg.tsx";
import { modelsOf, Refusal, setUp } from "../../state/settings.ts";
import { reason } from "../../state/state.ts";
import { CHECKS, refusalOf } from "../../talk/after/failure-text.ts";
import type { Word } from "../../words.ts";
import { APIS, SERVICES } from "./presets.ts";

export function Field({
  label,
  name,
  wrong = false,
  aside,
  ...rest
}: {
  label: Word;
  name: string;
  /** What it holds was refused. */
  wrong?: boolean;
  /** Stands at the right of its label. */
  aside?: ReactNode;
  type?: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
}): ReactNode {
  const { t } = useWords();
  return (
    <label className="field">
      <span>
        {t(label)}
        {aside}
      </span>
      <input name={name} aria-label={t(label)} aria-invalid={wrong || undefined} autoComplete="off" spellCheck={false} {...rest} />
    </label>
  );
}

/** Why something failed: the original words, and what the service said when it was asked. */
interface Failure {
  words: string;
  check?: Refusal["check"];
}

/** Runs one thing at a time and keeps why it failed. */
function useWork(): { busy: boolean; error: Failure | null; work: (f: () => Promise<void>) => Promise<void> } {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);
  const work = async (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(e instanceof Refusal ? { words: e.message, check: e.check } : { words: reason(e) });
    }
    setBusy(false);
  };
  return { busy, error, work };
}

const plainly = ({ words, check }: Failure, own: boolean) => (check && CHECKS[check.result]) || refusalOf(words, own);

/** Why a service was not taken: in a plain sentence, and the original words for who wants them. */
function Refused({ error, own }: { error: Failure; own: boolean }): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  const says = plainly(error, own)?.says;
  return (
    <div className="refused">
      <p className="trouble" role="alert">
        <Icon name="alert" size={15} />
        {says ? t(says) : error.words}
        {says && error.words && (
          <button type="button" className="words" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t("详情")}
          </button>
        )}
      </p>
      {says && (
        <Motion on={open} kind="grow">
          <p className="original mono">{error.words}</p>
        </Motion>
      )}
    </div>
  );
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
          {error.words}
        </p>
      )}
    </div>
  );
}

/**
 * The key of a service, and what a service of the user's own needs besides. `id`: which one; "" for one of their own.
 * `known`: pure has it already, so only the key can change.
 */
export function KeyForm({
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
  const box = useRef<HTMLFormElement>(null);
  const refused = error ? plainly(error, !id) : null;
  const wrong = refused?.field;
  // What was refused is ready to be typed over.
  useEffect(() => {
    if (!error || !wrong) return;
    const input = box.current?.elements.namedItem(wrong);
    if (input instanceof HTMLInputElement) input.select();
  }, [error, wrong]);
  if (choose) return <FirstModel provider={choose} done={done} />;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (busy || !form.checkValidity()) return;
    const data = new FormData(form);
    const get = (name: string) => String(data.get(name) ?? "").trim();
    const address = known || (preset && !preset.baseURL) ? {} : { api: preset?.api ?? api, baseURL: preset?.baseURL ?? get("baseURL") };
    const provider = id || get("name");
    const key = get("key");
    void work(async () => {
      const inUse = await setUp({ provider, ...(key ? { key } : {}), ...address, typed: !id });
      form.reset();
      if (inUse) done();
      else setChoose(provider);
    });
  };
  const preset = SERVICES.find((s) => s.id === id);
  return (
    <form
      ref={box}
      className={id ? "form" : "form two"}
      noValidate
      onSubmit={submit}
      onInput={(e) => setReady(e.currentTarget.checkValidity())}
    >
      {!id && (
        <>
          <Field label="名称" name="name" required placeholder="deepseek" />
          <Field label="地址" name="baseURL" type="url" required placeholder="https://" wrong={wrong === "baseURL"} />
          <div className="field">
            <span>{t("接口格式")}</span>
            <Seg label={t("接口格式")} value={api} options={Object.entries(APIS) as [keyof typeof APIS, string][]} pick={setApi} />
          </div>
        </>
      )}
      <Field
        label="API 密钥"
        name="key"
        type="password"
        required={!!id}
        wrong={wrong === "key"}
        aside={
          preset && (
            <a href={preset.keys} target="_blank" rel="noreferrer" title={preset.keys}>
              {t("获取密钥")}
            </a>
          )
        }
      />
      {error && <Refused error={error} own={!id} />}
      {children(ready && !busy)}
    </form>
  );
}
