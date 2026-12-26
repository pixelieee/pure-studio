// The agent's own settings, as rows: what new tasks start with, how it keeps itself in bounds, which files it guards.
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { Config, Setting } from "../../shared/config.ts";
import type { Effort } from "../../shared/protocol.ts";
import { EFFORTS, ModelList, short } from "../compose/pickers.tsx";
import { useWords } from "../context.ts";
import { Menu } from "../parts/menu.tsx";
import { loadModels, saveConfig, setNextModel } from "../state/settings.ts";
import type { State } from "../state/state.ts";
import type { Word } from "../words.ts";
import { Choice, Group, Switch } from "./rows.tsx";

/** Says who decides when it is not the user's own choice. */
function useOverruled(): (s: Setting<unknown>) => string {
  const { t } = useWords();
  return (s) =>
    s.source === "project"
      ? t("这个项目自己的设置文件说了算")
      : s.source === "environment"
        ? `${t("由环境变量决定：")}${s.variable ?? ""}`
        : "";
}

/** Which model new tasks start with, and how hard it thinks. */
export function NextModel({ state, config }: { state: State; config: Config }): ReactNode {
  const { t } = useWords();
  const overruled = useOverruled();
  useEffect(() => void loadModels(), []);
  const { provider, model, effort } = config;
  const now = state.models?.find((m) => m.provider === provider.value && m.id === model.value);
  const note = overruled(model);
  return (
    <Group title={t("新任务")}>
      <div className="setting">
        <span className="said">
          {t("模型")}
          {note && <small>{note}</small>}
        </span>
        <Menu label={t("模型")} text={now?.name ?? short(model.value ?? t("选一个模型"))} className="plain">
          {(close) => (
            <ModelList
              models={state.models ?? []}
              now={now}
              pick={(m) => {
                close();
                void setNextModel(m);
              }}
            />
          )}
        </Menu>
      </div>
      {!!now?.efforts?.length && (
        <Choice
          name={t("思考强度")}
          note={overruled(effort)}
          value={effort.value as Effort}
          options={now.efforts.map((e) => [e, t(EFFORTS[e])])}
          pick={(e) => void saveConfig({ effort: e })}
        />
      )}
    </Group>
  );
}

const WORKERS = [2, 4, 6, 8, 12, 16];

export function Conversation({ config }: { config: Config }): ReactNode {
  const { t } = useWords();
  const overruled = useOverruled();
  const { "compaction.auto": compact, repeatGuard, "swarm.workers": workers } = config;
  const counts = [...new Set([...WORKERS, workers.value])].sort((a, b) => a - b);
  return (
    <>
      <Group title={t("上下文")}>
        <Switch
          name={t("快满时自动压缩")}
          note={overruled(compact) || t("把前面的对话总结成一段")}
          on={compact.value}
          set={(on) => void saveConfig({ "compaction.auto": on ? null : false })}
        />
        <Switch
          name={t("防止原地打转")}
          note={overruled(repeatGuard) || t("反复得到同样的结果时先提醒它，再不变就停下")}
          on={repeatGuard.value !== false}
          set={(on) => void saveConfig({ repeatGuard: on ? null : false })}
        />
      </Group>
      <Group title={t("协作")}>
        <Choice
          name={t("最多几个 agent 同时干活")}
          note={overruled(workers)}
          value={workers.value}
          options={counts.map((n) => [n, String(n)])}
          pick={(n) => void saveConfig({ "swarm.workers": n })}
        />
      </Group>
    </>
  );
}

/** Names of files that are asked about whatever the mode is, on top of those that pure always guards. */
export function Guarded({ config }: { config: Config }): ReactNode {
  const { t } = useWords();
  const [adding, setAdding] = useState(false);
  const names = config.protectedPaths.value;
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (name && !names.includes(name)) void saveConfig({ protectedPaths: [...names, name] });
    setAdding(false);
  };
  return (
    <Group
      title={t("改这些文件时总会问你")}
      foot={t("git、编辑器和各家 agent 的配置本来就在里面。就算开了全自动，改它们也会先问。" satisfies Word)}
    >
      {names.map((name) => (
        <div key={name} className="setting">
          <span className="mono cut">{name}</span>
          <button
            type="button"
            className="plain"
            onClick={() => void saveConfig({ protectedPaths: names.length > 1 ? names.filter((n) => n !== name) : null })}
          >
            {t("移除")}
          </button>
        </div>
      ))}
      {adding ? (
        <form className="setting add-name" onSubmit={add}>
          <input
            name="name"
            aria-label={t("文件名")}
            placeholder="Makefile"
            autoComplete="off"
            spellCheck={false}
            // biome-ignore lint/a11y/noAutofocus: the user just asked for this field
            autoFocus
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setAdding(false);
            }}
          />
          <button type="submit" className="plain">
            {t("添加")}
          </button>
        </form>
      ) : (
        <div className="setting">
          <span>{t("文件名")}</span>
          <button type="button" className="plain" onClick={() => setAdding(true)}>
            {t("添加")}
          </button>
        </div>
      )}
    </Group>
  );
}
