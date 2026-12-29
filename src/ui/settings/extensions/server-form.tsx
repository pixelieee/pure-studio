// Writing an MCP server of the user's own: a command or an address, and what it needs to know.
import { type ClipboardEvent, type FormEvent, type ReactNode, useId, useState } from "react";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { Seg } from "../../parts/seg.tsx";
import type { Word } from "../../words.ts";
import { intoView, Trouble } from "./parts.tsx";
import { type Draft, EMPTY, type Pair, readConfig, splitCommand } from "./server-text.ts";

/** Names with values, a row each; there is always one empty row to type in. */
function Pairs({ title, pairs, set }: { title: Word; pairs: readonly Pair[]; set: (pairs: Pair[]) => void }): ReactNode {
  const { t } = useWords();
  const rows = [...pairs, { name: "", value: "" }];
  const put = (at: number, p: Partial<Pair>) => set(rows.map((r, i) => (i === at ? { ...r, ...p } : r)).filter((r) => r.name || r.value));
  return (
    <fieldset className="field pairs">
      <legend>{t(title)}</legend>
      {rows.map((p, i) => (
        <div key={i}>
          <input
            aria-label={`${t(title)} ${t("名称")}`}
            className="mono"
            value={p.name}
            readOnly={p.kept}
            placeholder={title === "请求头" ? "Authorization" : "API_KEY"}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => put(i, { name: e.target.value })}
          />
          <input
            aria-label={p.name ? `${t("值")} ${p.name}` : t("值")}
            className="mono"
            type="password"
            value={p.value}
            placeholder={p.kept ? t("已保存，不改就留空") : ""}
            autoComplete="off"
            onChange={(e) => put(i, { value: e.target.value })}
          />
          <IconButton name="x" label={t("移除")} off={i === pairs.length} onClick={() => set(pairs.filter((_, at) => at !== i))} />
        </div>
      ))}
    </fieldset>
  );
}

/** `was`: the server as it is, when one is changed. `taken`: names that a new one can't have. */
export function ServerForm({
  was,
  taken,
  error,
  close,
  save,
}: {
  was: Draft | null;
  taken: readonly string[];
  error: string;
  close: () => void;
  save: (draft: Draft) => Promise<boolean>;
}): ReactNode {
  const { t, lang } = useWords();
  const [draft, setDraft] = useState<Draft>(was ?? EMPTY);
  const [busy, setBusy] = useState(false);
  /** Only what was refused here, not what went wrong before. */
  const [tried, setTried] = useState(false);
  const [more, setMore] = useState(0);
  const id = useId();
  const put = (some: Partial<Draft>) => setDraft((d) => ({ ...d, ...some }));
  const { kind } = draft;
  const doubled = taken.includes(draft.name.trim());
  const ready = !!draft.name.trim() && !doubled && (kind === "url" ? !!draft.url.trim() : splitCommand(draft.command).length > 0);
  // The whole configuration from a README, wherever in the form it is pasted.
  const paste = (e: ClipboardEvent) => {
    const found = readConfig(e.clipboardData.getData("text"));
    if (!found[0]) return;
    e.preventDefault();
    setDraft({ ...found[0], name: was?.name ?? (found[0].name || draft.name) });
    setMore(found.length - 1);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    if (await save(draft)) return close();
    setBusy(false);
    setTried(true);
  };
  return (
    <form
      ref={intoView}
      className="form writing"
      aria-label={was?.name ?? t("添加 MCP 服务器")}
      onSubmit={(e) => void submit(e)}
      onPaste={paste}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        close();
      }}
    >
      {was ? (
        <span className="mono">{was.name}</span>
      ) : (
        <>
          <p className="hint">{t("说明文档里的 JSON 配置可以直接粘贴到这里。")}</p>
          <label className="field">
            <span>
              {t("名称")}
              {doubled && <em>{t("已有同名的服务器")}</em>}
            </span>
            <input
              value={draft.name}
              placeholder="github"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={doubled || undefined}
              // biome-ignore lint/a11y/noAutofocus: the user just asked for this form
              autoFocus
              onChange={(e) => put({ name: e.target.value })}
            />
          </label>
        </>
      )}
      <Seg
        label={t("连接方式")}
        value={kind}
        options={[
          ["command", t("运行命令")],
          ["url", t("连接网址")],
        ]}
        pick={(k) => put({ kind: k, pairs: [] })}
      />
      <label className="field" htmlFor={id}>
        <span>{t(kind === "url" ? "地址" : "命令")}</span>
        <input
          id={id}
          key={kind}
          className="mono"
          value={kind === "url" ? draft.url : draft.command}
          placeholder={kind === "url" ? "https://" : "npx -y @modelcontextprotocol/server-filesystem ."}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => put(kind === "url" ? { url: e.target.value } : { command: e.target.value })}
        />
      </label>
      <Pairs title={kind === "url" ? "请求头" : "环境变量"} pairs={draft.pairs} set={(pairs) => put({ pairs })} />
      {more > 0 && (
        <p className="hint">
          {lang === "zh" ? `这段配置里还有 ${more} 个，请逐个添加。` : `The configuration has ${more} more; add them one by one.`}
        </p>
      )}
      {tried && <Trouble>{error}</Trouble>}
      <div className="buttons">
        <button type="button" className="plain" onClick={close}>
          {t("取消")}
        </button>
        <button type="submit" className="main" disabled={!ready || busy}>
          {t("保存")}
        </button>
      </div>
    </form>
  );
}
